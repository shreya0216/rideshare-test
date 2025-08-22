import React, { useState, useEffect, useCallback } from 'react';

// Since Supabase import might be causing issues, let's make it conditional
let supabase: any = null;
try {
  const { createClient } = require('@supabase/supabase-js');
  const supabaseUrl = process.env.REACT_APP_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY || '';
  if (supabaseUrl && supabaseAnonKey) {
    supabase = createClient(supabaseUrl, supabaseAnonKey);
  }
} catch (error) {
  console.warn('Supabase not available:', error);
}

// Type definitions
interface TripTracking {
  id: string;
  booking_id: string;
  driver_id: string;
  passenger_id: string;
  current_latitude: number;
  current_longitude: number;
  estimated_arrival: string | null;
  trip_status: 'pending' | 'accepted' | 'picked_up' | 'in_transit' | 'completed' | 'cancelled';
  shared_with_emergency_contact: boolean;
  last_update: string;
  created_at: string;
}

interface EmergencyContact {
  id: string;
  user_id: string;
  contact_name: string;
  contact_phone: string;
  relationship: string;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

interface Profile {
  id: string;
  emails: string | null;
  full_name: string | null;
  phone: string | null;
  role: string | null;
  avatar_url?: string | null;
  average_rating: number | null;
}

interface LiveLocationSharingProps {
  bookingId: string;
  currentUserId: string;
  userType: 'driver' | 'passenger';
  tripStatus?: TripTracking['trip_status'];
  currentLocation?: { lat: number; lng: number };
  onEmergencyCall?: (contact: EmergencyContact) => void;
}

const LiveLocationSharing: React.FC<LiveLocationSharingProps> = ({
  bookingId,
  currentUserId,
  userType,
  tripStatus,
  currentLocation,
  onEmergencyCall
}) => {
  const [tripData, setTripData] = useState<TripTracking | null>(null);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([]);
  const [userProfile, setUserProfile] = useState<Profile | null>(null);
  const [isSharing, setIsSharing] = useState<boolean>(false);
  const [shareMessage, setShareMessage] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch trip data, emergency contacts, and user profile
  const fetchData = useCallback(async (): Promise<void> => {
    if (!supabase) {
      console.warn('Supabase client not configured');
      return;
    }

    try {
      setLoading(true);
      
      // Fetch trip tracking data
      const { data: tripDataResult, error: tripError } = await supabase
        .from('trip_tracking')
        .select('*')
        .eq('booking_id', bookingId)
        .single();

      if (tripError && tripError.code !== 'PGRST116') {
        console.warn('Trip tracking not found:', tripError);
      } else if (tripDataResult) {
        setTripData(tripDataResult);
        setIsSharing(tripDataResult.shared_with_emergency_contact);
      }

      // Fetch user profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('id, emails, full_name, phone, role, avatar_url, average_rating')
        .eq('id', currentUserId)
        .maybeSingle();

      if (profileError && profileError.code !== 'PGRST116') {
        console.warn('Profile not found:', profileError);
      } else if (profileData) {
        setUserProfile(profileData);
      }

      // Fetch emergency contacts for current user
      const { data: contactsData, error: contactsError } = await supabase
        .from('emergency_contacts')
        .select('*')
        .eq('user_id', currentUserId)
        .order('is_primary', { ascending: false });

      if (contactsError && contactsError.code !== 'PGRST116') {
        console.warn('Emergency contacts error:', contactsError);
        setEmergencyContacts([]);
      } else if (contactsData) {
        setEmergencyContacts(contactsData);
      }

    } catch (err) {
      console.error('Error fetching data:', err);
      setError('Failed to load trip information');
    } finally {
      setLoading(false);
    }
  }, [bookingId, currentUserId]);

  // Toggle emergency contact sharing
  const toggleEmergencySharing = async (): Promise<void> => {
    if (!supabase) {
      setError('Supabase client not configured');
      return;
    }

    try {
      setLoading(true);
      const newSharingStatus = !isSharing;

      if (tripData) {
        // Update existing trip tracking
        const { error: updateError } = await supabase
          .from('trip_tracking')
          .update({ 
            shared_with_emergency_contact: newSharingStatus,
            last_update: new Date().toISOString()
          })
          .eq('booking_id', bookingId);

        if (updateError) throw updateError;
      } else {
        // Create new trip tracking entry if it doesn't exist
        const { error: insertError } = await supabase
          .from('trip_tracking')
          .insert({
            booking_id: bookingId,
            driver_id: userType === 'driver' ? currentUserId : '',
            passenger_id: userType === 'passenger' ? currentUserId : '',
            current_latitude: currentLocation?.lat || 0,
            current_longitude: currentLocation?.lng || 0,
            trip_status: tripStatus || 'pending',
            shared_with_emergency_contact: newSharingStatus,
            last_update: new Date().toISOString()
          });

        if (insertError) throw insertError;
      }

      setIsSharing(newSharingStatus);
      
      if (newSharingStatus) {
        await sendEmergencyNotification();
      }

      setError(null);
    } catch (err) {
      console.error('Error toggling sharing:', err);
      setError('Failed to update sharing status');
    } finally {
      setLoading(false);
    }
  };

  // Send emergency notification
  const sendEmergencyNotification = async (): Promise<void> => {
    try {
      await createShareMessage();

      if (navigator.share && shareMessage) {
        try {
          await navigator.share({
            title: '🚨 Emergency Ride Sharing Alert',
            text: shareMessage,
            url: `${window.location.origin}/track-trip/${bookingId}`
          });
        } catch (shareError) {
          await copyToClipboard(shareMessage);
        }
      } else if (shareMessage) {
        await copyToClipboard(shareMessage);
      }

    } catch (err) {
      console.error('Error sending notification:', err);
      setError('Failed to send emergency notification');
    }
  };

  // Helper function to copy to clipboard
  const copyToClipboard = async (text: string): Promise<void> => {
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
      } else {
        // Fallback for older browsers
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      alert('Emergency alert copied to clipboard! Share with your emergency contacts.');
    } catch (err) {
      console.error('Failed to copy to clipboard:', err);
    }
  };

  // Create share message
  const createShareMessage = async (): Promise<string> => {
    if (!currentLocation) return '';

    const tripLink = `${window.location.origin}/track-trip/${bookingId}`;
    
    const message = `🚗 RIDE SHARING SAFETY ALERT 🚗

${userProfile?.full_name || 'User'} is currently on a ride and sharing live location for safety.

📍 Current Status: ${(tripStatus || tripData?.trip_status || 'pending').replace('_', ' ').toUpperCase()}
🕐 Last Updated: ${new Date().toLocaleString()}
📱 Track Live: ${tripLink}

Trip Details:
- Booking ID: ${bookingId}
- Current Location: ${currentLocation.lat.toFixed(6)}, ${currentLocation.lng.toFixed(6)}
- Phone: ${userProfile?.phone || 'Not available'}

${tripData?.estimated_arrival ? `⏰ Estimated Arrival: ${new Date(tripData.estimated_arrival).toLocaleString()}` : ''}

🚨 This is an automated safety message. Reply if you need to reach me urgently.

Emergency Services: 100 (Police), 108 (Ambulance)`.trim();

    setShareMessage(message);
    return message;
  };

  // Handle emergency call
  const handleEmergencyCall = (contact: EmergencyContact): void => {
    if (onEmergencyCall) {
      onEmergencyCall(contact);
    } else {
      window.open(`tel:${contact.contact_phone}`);
    }
  };

  // Handle adding new emergency contact
  const handleAddEmergencyContact = (): void => {
    alert('Navigate to Profile Settings to add emergency contacts');
  };

  // Format time difference
  const getTimeDifference = (timestamp: string): string => {
    const now = new Date();
    const time = new Date(timestamp);
    const diffMs = now.getTime() - time.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} min ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ${diffMins % 60}m ago`;
    return time.toLocaleDateString();
  };

  // Get status color
  const getStatusColor = (status: TripTracking['trip_status']): string => {
    switch (status) {
      case 'pending': return 'text-yellow-600 bg-yellow-100';
      case 'accepted': return 'text-blue-600 bg-blue-100';
      case 'picked_up': return 'text-green-600 bg-green-100';
      case 'in_transit': return 'text-green-600 bg-green-100';
      case 'completed': return 'text-gray-600 bg-gray-100';
      case 'cancelled': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Create share message when location or trip data changes
  useEffect(() => {
    if (currentLocation && isSharing) {
      createShareMessage();
    }
  }, [tripData, currentLocation, isSharing, userProfile, tripStatus]);

  if (loading && !tripData && !userProfile) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-4 bg-gray-200 rounded w-3/4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
          <div className="h-8 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-4 text-white">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          Live Trip Sharing
        </h2>
        <p className="text-blue-100 text-sm mt-1">
          Share your trip status with emergency contacts
        </p>
      </div>

      <div className="p-4 space-y-4">
        {/* User Info */}
        {userProfile && (
          <div className="bg-gray-50 rounded-lg p-4">
            <h3 className="font-medium text-gray-800 mb-3">Trip Participant</h3>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                {userProfile.avatar_url ? (
                  <img 
                    src={userProfile.avatar_url} 
                    alt={userProfile.full_name || 'User'} 
                    className="w-12 h-12 rounded-full object-cover" 
                  />
                ) : (
                  <span className="text-blue-600 font-semibold text-lg">
                    {userProfile.full_name ? userProfile.full_name.charAt(0).toUpperCase() : '?'}
                  </span>
                )}
              </div>
              <div className="flex-1">
                <p className="font-medium text-gray-800">{userProfile.full_name || 'Unknown User'}</p>
                <p className="text-sm text-gray-600">{userProfile.phone || 'No phone'}</p>
                <p className="text-sm text-gray-500 capitalize">
                  {userProfile.role || 'user'} • ⭐ {userProfile.average_rating || 0}/5
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Trip Status */}
        <div className="bg-gray-50 rounded-lg p-4">
          <h3 className="font-medium text-gray-800 mb-3">Trip Status</h3>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Current Status:</span>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(tripStatus || tripData?.trip_status || 'pending')}`}>
                {(tripStatus || tripData?.trip_status || 'pending').replace('_', ' ').toUpperCase()}
              </span>
            </div>
            
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Last Updated:</span>
              <span className="text-sm text-gray-800">
                {tripData?.last_update ? getTimeDifference(tripData.last_update) : 'Just now'}
              </span>
            </div>

            {tripData?.estimated_arrival && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">ETA:</span>
                <span className="text-sm text-gray-800">
                  {new Date(tripData.estimated_arrival).toLocaleTimeString()}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Booking ID:</span>
              <span className="text-sm font-mono text-gray-800">{bookingId}</span>
            </div>
          </div>
        </div>

        {/* Emergency Sharing Toggle */}
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-medium text-gray-800">Emergency Contact Sharing</h3>
            <button
              onClick={toggleEmergencySharing}
              disabled={loading}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                isSharing ? 'bg-green-600' : 'bg-gray-300'
              } ${loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  isSharing ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
          
          <p className="text-sm text-gray-600 mb-3">
            {isSharing 
              ? '✅ Your trip is being shared with emergency contacts'
              : '⚠️ Enable to share your live location for safety'
            }
          </p>

          {isSharing && (
            <button
              onClick={sendEmergencyNotification}
              disabled={loading}
              className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors text-sm font-medium"
            >
              📤 Send Update to Contacts
            </button>
          )}
        </div>

        {/* Emergency Contacts */}
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <h3 className="font-medium text-gray-800 mb-3 flex items-center gap-2">
            <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            Emergency Contacts
          </h3>
          
          <div className="space-y-2">
            {/* Default Emergency Numbers */}
            <button
              onClick={() => window.open('tel:100')}
              className="w-full flex items-center justify-between p-3 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
            >
              <div className="text-left">
                <p className="font-medium text-gray-800">🚨 Police Emergency</p>
                <p className="text-sm text-gray-600">100</p>
              </div>
              <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
            </button>

            <button
              onClick={() => window.open('tel:108')}
              className="w-full flex items-center justify-between p-3 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
            >
              <div className="text-left">
                <p className="font-medium text-gray-800">🚑 Ambulance</p>
                <p className="text-sm text-gray-600">108</p>
              </div>
              <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
            </button>

            {/* User's Emergency Contacts */}
            {emergencyContacts.length > 0 ? (
              emergencyContacts.map((contact) => (
                <button
                  key={contact.id}
                  onClick={() => handleEmergencyCall(contact)}
                  className="w-full flex items-center justify-between p-3 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                >
                  <div className="text-left">
                    <p className="font-medium text-gray-800 flex items-center gap-2">
                      {contact.contact_name}
                      {contact.is_primary && (
                        <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                          PRIMARY
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-gray-600">{contact.contact_phone}</p>
                    {contact.relationship && (
                      <p className="text-xs text-gray-500 capitalize">{contact.relationship}</p>
                    )}
                  </div>
                  <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                </button>
              ))
            ) : (
              <div className="text-center py-4">
                <p className="text-gray-600 text-sm mb-3">No personal emergency contacts added</p>
                <button 
                  onClick={handleAddEmergencyContact}
                  className="text-blue-600 hover:text-blue-700 text-sm font-medium"
                >
                  + Add Emergency Contact
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Current Location Info */}
        {currentLocation && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-medium text-gray-800 mb-3">Current Location</h3>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Latitude:</span>
                <span className="font-mono text-gray-800">{currentLocation.lat.toFixed(6)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Longitude:</span>
                <span className="font-mono text-gray-800">{currentLocation.lng.toFixed(6)}</span>
              </div>
              <button
                onClick={() => {
                  const mapsUrl = `https://www.google.com/maps?q=${currentLocation.lat},${currentLocation.lng}`;
                  window.open(mapsUrl, '_blank');
                }}
                className="w-full mt-2 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
              >
                📍 Open in Google Maps
              </button>
            </div>
          </div>
        )}

        {/* Share Message Preview */}
        {shareMessage && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <h3 className="font-medium text-gray-800 mb-3">Shared Message Preview</h3>
            <div className="bg-white border rounded p-3 text-sm text-gray-700 whitespace-pre-line max-h-32 overflow-y-auto">
              {shareMessage}
            </div>
            <button
              onClick={() => copyToClipboard(shareMessage)}
              className="w-full mt-3 bg-gray-600 text-white py-2 px-4 rounded-lg hover:bg-gray-700 transition-colors text-sm font-medium"
            >
              📋 Copy to Clipboard
            </button>
          </div>
        )}

        {/* Error Display */}
        {error && (
          <div className="bg-red-100 border border-red-300 rounded-lg p-3">
            <p className="text-red-700 text-sm">{error}</p>
            <button
              onClick={() => setError(null)}
              className="mt-2 text-red-600 hover:text-red-700 text-sm font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Safety Tips */}
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <h3 className="font-medium text-gray-800 mb-3">🛡️ Safety Tips</h3>
          <ul className="text-sm text-gray-700 space-y-1">
            <li>• Always verify driver/passenger details before starting</li>
            <li>• Share your trip with trusted contacts</li>
            <li>• Keep your phone charged</li>
            <li>• Trust your instincts - if something feels wrong, call for help</li>
            <li>• In emergency, call 100 (Police) or 108 (Ambulance)</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

// Default export
// Default export
export default LiveLocationSharing;

// Named export for flexibility
export { LiveLocationSharing };
