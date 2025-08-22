// TestMapPage.tsx - Fixed TypeScript errors
import React, { useState } from 'react';
import MapComponent from '../components/maps/MapComponent';
import LiveLocationSharing from '../components/maps/LiveLocationSharing';

// Define the trip status type to match your components
type TripStatus = 'pending' | 'accepted' | 'picked_up' | 'in_transit' | 'completed' | 'cancelled';

const TestMapPage = () => {
  const [tripStatus, setTripStatus] = useState<TripStatus>('in_transit');
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | undefined>(undefined);

  // Type-safe handler for trip status changes
  const handleTripStatusChange = (status: TripStatus) => {
    setTripStatus(status);
  };

  // Type-safe handler for location updates
  const handleLocationUpdate = (location: { lat: number; lng: number }) => {
    setCurrentLocation(location);
  };

  return (
    <div className="h-screen flex bg-gray-100">
      {/* Map Component - 2/3 of screen */}
      <div className="w-2/3 h-full">
        <MapComponent
          bookingId="TEST-BOOKING-123"
          currentUserId="your-user-id-here"  // Replace with actual UUID
          userType="passenger"
          onTripStatusChange={handleTripStatusChange}
          onLocationUpdate={handleLocationUpdate}
        />
      </div>
      
      {/* Info Panel - 1/3 of screen */}
      <div className="w-1/3 h-full overflow-y-auto">
        <LiveLocationSharing
          bookingId="TEST-BOOKING-123"
          currentUserId="your-user-id-here"  // Replace with actual UUID
          userType="passenger"
          tripStatus={tripStatus}
          currentLocation={currentLocation}
        />
      </div>
    </div>
  );
};

export default TestMapPage;