// MapComponent.tsx - Updated with direct supabase import
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';

// Direct supabase client creation
const supabaseUrl = process.env.REACT_APP_SUPABASE_URL!;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY!;
const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface TripTracking {
  id: string;
  booking_id: string;
  driver_id: string;
  passenger_id: string;
  current_latitude: number;
  current_longitude: number;
  estimated_arrival: string;
  trip_status: 'pending' | 'accepted' | 'picked_up' | 'in_transit' | 'completed' | 'cancelled';
  shared_with_emergency_contact: boolean;
  last_update: string;
  created_at: string;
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

interface MapComponentProps {
  bookingId: string;
  currentUserId: string;
  userType: 'driver' | 'passenger';
  onTripStatusChange?: (status: TripTracking['trip_status']) => void;
  onLocationUpdate?: (location: { lat: number; lng: number }) => void;
}

interface MarkerInfo {
  marker: google.maps.Marker;
  infoWindow: google.maps.InfoWindow;
  type: 'driver' | 'passenger';
}

const MapComponent: React.FC<MapComponentProps> = ({
  bookingId,
  currentUserId,
  userType,
  onTripStatusChange,
  onLocationUpdate
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<string, MarkerInfo>>(new Map());
  const routeRendererRef = useRef<google.maps.DirectionsRenderer | null>(null);
  const realtimeChannelRef = useRef<any>(null);

  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [tripData, setTripData] = useState<TripTracking | null>(null);
  const [driverProfile, setDriverProfile] = useState<Profile | null>(null);
  const [passengerProfile, setPassengerProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize Google Maps
  const initializeMap = useCallback(() => {
    if (!mapRef.current || !window.google) return;

    const map = new window.google.maps.Map(mapRef.current, {
      center: { lat: 18.5204, lng: 73.8567 }, // Default to Pune
      zoom: 14,
      styles: [
        {
          featureType: 'poi',
          elementType: 'labels',
          stylers: [{ visibility: 'off' }]
        }
      ],
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      zoomControl: true,
      gestureHandling: 'cooperative'
    });

    mapInstanceRef.current = map;

    // Initialize directions renderer for route display
    routeRendererRef.current = new window.google.maps.DirectionsRenderer({
      suppressMarkers: true, // We'll handle markers manually
      polylineOptions: {
        strokeColor: '#4285F4',
        strokeWeight: 4,
        strokeOpacity: 0.8
      }
    });
    routeRendererRef.current.setMap(map);

    setIsMapLoaded(true);
  }, []);

  // Create or update marker
  const createOrUpdateMarker = useCallback((
    userId: string,
    position: { lat: number; lng: number },
    type: 'driver' | 'passenger',
    profileInfo?: Profile | null
  ) => {
    if (!mapInstanceRef.current) return;

    const existingMarker = markersRef.current.get(userId);

    if (existingMarker) {
      // Update existing marker position
      existingMarker.marker.setPosition(position);
      
      // Update info window content
      const content = `
        <div style="padding: 8px; min-width: 180px;">
          <h4 style="margin: 0 0 8px 0; color: #333;">
            ${type === 'driver' ? '🚗 Driver' : '👤 Passenger'}
          </h4>
          ${profileInfo?.full_name ? `<p style="margin: 4px 0;"><strong>${profileInfo.full_name}</strong></p>` : ''}
          ${profileInfo?.phone ? `<p style="margin: 4px 0; color: #666;">📞 ${profileInfo.phone}</p>` : ''}
          ${profileInfo?.average_rating ? `<p style="margin: 4px 0; color: #666;">⭐ ${profileInfo.average_rating}/5</p>` : ''}
          ${tripData?.trip_status ? `<p style="margin: 4px 0; color: #666;">Status: ${tripData.trip_status.replace('_', ' ')}</p>` : ''}
          <p style="margin: 4px 0; font-size: 12px; color: #888;">
            📍 ${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}
          </p>
        </div>
      `;
      existingMarker.infoWindow.setContent(content);
    } else {
      // Create new marker
      const icon = {
        url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
          <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="16" cy="16" r="12" fill="${type === 'driver' ? '#10B981' : '#3B82F6'}" stroke="white" stroke-width="3"/>
            <text x="16" y="20" font-family="Arial" font-size="12" font-weight="bold" text-anchor="middle" fill="white">
              ${type === 'driver' ? '🚗' : '👤'}
            </text>
          </svg>
        `)}`,
        scaledSize: new window.google.maps.Size(32, 32),
        anchor: new window.google.maps.Point(16, 16)
      };

      const marker = new window.google.maps.Marker({
        position,
        map: mapInstanceRef.current,
        icon,
        title: `${type === 'driver' ? 'Driver' : 'Passenger'}: ${profileInfo?.full_name || 'Unknown'}`,
        animation: google.maps.Animation.DROP
      });

      const infoWindow = new window.google.maps.InfoWindow({
        content: `
          <div style="padding: 8px; min-width: 180px;">
            <h4 style="margin: 0 0 8px 0; color: #333;">
              ${type === 'driver' ? '🚗 Driver' : '👤 Passenger'}
            </h4>
            ${profileInfo?.full_name ? `<p style="margin: 4px 0;"><strong>${profileInfo.full_name}</strong></p>` : ''}
            ${profileInfo?.phone ? `<p style="margin: 4px 0; color: #666;">📞 ${profileInfo.phone}</p>` : ''}
            ${profileInfo?.average_rating ? `<p style="margin: 4px 0; color: #666;">⭐ ${profileInfo.average_rating}/5</p>` : ''}
            ${tripData?.trip_status ? `<p style="margin: 4px 0; color: #666;">Status: ${tripData.trip_status.replace('_', ' ')}</p>` : ''}
            <p style="margin: 4px 0; font-size: 12px; color: #888;">
              📍 ${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}
            </p>
          </div>
        `
      });

      marker.addListener('click', () => {
        // Close all other info windows
        markersRef.current.forEach(markerInfo => {
          markerInfo.infoWindow.close();
        });
        infoWindow.open(mapInstanceRef.current, marker);
      });

      markersRef.current.set(userId, { marker, infoWindow, type });
    }
  }, [tripData]);

  // Fetch trip data and user profiles
  const fetchTripData = useCallback(async () => {
    try {
      // Fetch trip tracking data
      const { data: tripData, error: tripError } = await supabase
        .from('trip_tracking')
        .select('*')
        .eq('booking_id', bookingId)
        .single();

      if (tripError) {
        if (tripError.code === 'PGRST116') {
          setError('No active trip found for this booking');
        } else {
          throw tripError;
        }
        return;
      }

      setTripData(tripData);
      setError(null);

      // Fetch driver and passenger profiles
      const [driverResponse, passengerResponse] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, emails, full_name, phone, role, avatar_url, average_rating')
          .eq('id', tripData.driver_id)
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('id, emails, full_name, phone, role, avatar_url, average_rating')
          .eq('id', tripData.passenger_id)
          .maybeSingle()
      ]);

      if (driverResponse.data) setDriverProfile(driverResponse.data);
      if (passengerResponse.data) setPassengerProfile(passengerResponse.data);

      // Update markers with fetched data
      if (tripData.current_latitude && tripData.current_longitude) {
        const position = {
          lat: tripData.current_latitude,
          lng: tripData.current_longitude
        };

        // Create markers for both driver and passenger
        createOrUpdateMarker(
          tripData.driver_id,
          position,
          'driver',
          driverResponse.data ?? undefined
        );

        createOrUpdateMarker(
          tripData.passenger_id,
          position,
          'passenger',
          passengerResponse.data ?? undefined
        );

        // Center map on the location
        if (mapInstanceRef.current) {
          mapInstanceRef.current.setCenter(position);
        }

        // Notify parent component of location update
        onLocationUpdate?.(position);
      }

      // Notify parent component of status change
      onTripStatusChange?.(tripData.trip_status);
    } catch (err) {
      console.error('Error fetching trip data:', err);
      setError('Failed to load trip data');
    }
  }, [bookingId, createOrUpdateMarker, onLocationUpdate, onTripStatusChange]);

  // Subscribe to real-time updates
  const subscribeToUpdates = useCallback(() => {
    if (realtimeChannelRef.current) {
      supabase.removeChannel(realtimeChannelRef.current);
    }

    realtimeChannelRef.current = supabase
      .channel(`trip-tracking-${bookingId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trip_tracking',
          filter: `booking_id=eq.${bookingId}`
        },
        (payload) => {
          console.log('Real-time update received:', payload);

          if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
            const newData = payload.new as TripTracking;
            setTripData(newData);

            // Update markers with new position
            if (newData.current_latitude && newData.current_longitude) {
              const position = {
                lat: newData.current_latitude,
                lng: newData.current_longitude
              };

              createOrUpdateMarker(
                newData.driver_id,
                position,
                'driver',
                driverProfile ?? undefined
              );

              createOrUpdateMarker(
                newData.passenger_id,
                position,
                'passenger',
                passengerProfile ?? undefined
              );

              // Notify parent component
              onLocationUpdate?.(position);
            }

            // Notify parent component of status change
            onTripStatusChange?.(newData.trip_status);
          }
        }
      )
      .subscribe();

    return () => {
      if (realtimeChannelRef.current) {
        supabase.removeChannel(realtimeChannelRef.current);
      }
    };
  }, [bookingId, createOrUpdateMarker, onLocationUpdate, onTripStatusChange, driverProfile, passengerProfile]);

  // Update current user's location (for drivers mainly)
  const updateCurrentLocation = useCallback(async (position: GeolocationPosition) => {
    if (!tripData) return;

    const newLocation = {
      lat: position.coords.latitude,
      lng: position.coords.longitude
    };

    try {
      const { error } = await supabase
        .from('trip_tracking')
        .update({
          current_latitude: newLocation.lat,
          current_longitude: newLocation.lng,
          last_update: new Date().toISOString()
        })
        .eq('booking_id', bookingId);

      if (error) throw error;

      // Update local marker immediately for smooth UX
      const userProfile = userType === 'driver' ? driverProfile : passengerProfile;
      createOrUpdateMarker(
        currentUserId,
        newLocation,
        userType,
        userProfile ?? undefined
      );
    } catch (err) {
      console.error('Error updating location:', err);
    }
  }, [tripData, bookingId, currentUserId, userType, createOrUpdateMarker, driverProfile, passengerProfile]);

  // Start location tracking for current user
  const startLocationTracking = useCallback(() => {
    if (!navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      updateCurrentLocation,
      (error) => {
        console.error('Geolocation error:', error);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5000
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [updateCurrentLocation]);

  // Center map on user's current location
  const centerOnMyLocation = useCallback(() => {
    if (!navigator.geolocation || !mapInstanceRef.current) return;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const userLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        mapInstanceRef.current?.setCenter(userLocation);
        mapInstanceRef.current?.setZoom(16);
      },
      (error) => {
        console.error('Error getting current location:', error);
      }
    );
  }, []);

  // Initialize map on component mount
  useEffect(() => {
    if (window.google) {
      initializeMap();
    } else {
      // Wait for Google Maps to load
      const checkGoogleMaps = () => {
        if (window.google) {
          initializeMap();
        } else {
          setTimeout(checkGoogleMaps, 100);
        }
      };
      checkGoogleMaps();
    }
  }, [initializeMap]);

  // Fetch data and subscribe to updates when map is loaded
  useEffect(() => {
    if (isMapLoaded) {
      fetchTripData();
      const unsubscribe = subscribeToUpdates();
      const stopTracking = startLocationTracking();

      return () => {
        unsubscribe?.();
        stopTracking?.();
      };
    }
  }, [isMapLoaded, fetchTripData, subscribeToUpdates, startLocationTracking]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (realtimeChannelRef.current) {
        supabase.removeChannel(realtimeChannelRef.current);
      }
      markersRef.current.clear();
    };
  }, []);

  if (error) {
    return (
      <div className="h-full flex items-center justify-center bg-gray-100">
        <div className="text-center p-6">
          <div className="text-red-500 mb-2">⚠️</div>
          <h3 className="text-lg font-semibold text-gray-800 mb-2">Error Loading Map</h3>
          <p className="text-gray-600 mb-4">{error}</p>
          <button
            onClick={fetchTripData}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      {/* Map Container */}
      <div ref={mapRef} className="h-full w-full" />

      {/* Loading Overlay */}
      {!isMapLoaded && (
        <div className="absolute inset-0 bg-gray-100 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
            <p className="text-gray-600">Loading map...</p>
          </div>
        </div>
      )}

      {/* Map Controls */}
      <div className="absolute top-4 right-4 flex flex-col gap-2">
        <button
          onClick={centerOnMyLocation}
          className="p-2 bg-white rounded-lg shadow-lg hover:bg-gray-50 transition-colors"
          title="Center on my location"
        >
          <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>

      {/* Trip Status Indicator */}
      {tripData && (
        <div className="absolute bottom-4 left-4 bg-white rounded-lg shadow-lg p-3">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${
              tripData.trip_status === 'in_transit' ? 'bg-green-500 animate-pulse' :
              tripData.trip_status === 'accepted' ? 'bg-yellow-500' :
              tripData.trip_status === 'completed' ? 'bg-blue-500' :
              'bg-gray-500'
            }`}></div>
            <span className="text-sm font-medium text-gray-700 capitalize">
              {tripData.trip_status.replace('_', ' ')}
            </span>
          </div>
          {tripData.estimated_arrival && (
            <div className="text-xs text-gray-500 mt-1">
              ETA: {new Date(tripData.estimated_arrival).toLocaleTimeString()}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MapComponent;