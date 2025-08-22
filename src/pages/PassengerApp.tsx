import React, { useState, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useAuth } from '@/contexts/AuthContext';
import { ArrowLeft, Search, MapPin, Calendar, Clock, Users, History, MessageSquare, Shield, Navigation, Star, Phone, User, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
let supabase: any = null;
try {
  const { createClient } = require('@supabase/supabase-js');
  supabase = createClient(
    process.env.REACT_APP_SUPABASE_URL!,
    process.env.REACT_APP_SUPABASE_ANON_KEY!
  );
} catch (error) {
  console.warn('Supabase not available:', error);
}
import { useToast } from '@/hooks/use-toast';
import SupportChat from '@/components/SupportChat';
import TripHistory from '@/components/TripHistory';
import EmergencyContactsSOS from '@/components/EmergencyContactsSOS';
import LiveLocationSharing from '@/components/maps/LiveLocationSharing';
import PassengerProfile from '@/components/PassengerProfile';
import { Calendar as CalendarComponent } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { any } from 'zod';

// Complete type definitions with all required fields
interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: string | null;
  average_rating?: number | null;
  total_ratings?: number | null;
  emails?: string | null;
  avatar_url?: string | null;
}

interface Vehicle {
  car_model: string;
  car_type: string;
  color: string | null;
}

interface Ride {
  id: string;
  driver_id: string;
  from_city: string;
  to_city: string;
  departure_date: string;
  departure_time: string;
  pickup_point: string;
  price_per_seat: number;
  available_seats: number;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  profiles: Profile | null;
  vehicles: Vehicle | null;
}

interface BookingRideData {
  from_city: string;
  to_city: string;
  departure_date: string;
  departure_time: string;
  pickup_point: string;
  profiles: Profile | null;
}

interface Booking {
  id: string;
  passenger_id: string;
  ride_id: string;
  seats_booked: number;
  total_price: number;
  passenger_notes: string | null;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  created_at: string;
  bulk_booking_id: string | null;
  is_bulk_booking: boolean | null;
  notif_15min_sent: boolean | null;
  notif_15min_sent_at: string | null;
  notif_1hr_sent: boolean | null;
  notif_1hr_sent_at: string | null;
  notif_30min_sent: boolean | null;
  notif_30min_sent_at: string | null;
  notif_5min_sent: boolean | null;
  notif_5min_sent_at: string | null;
  notif_onroute_sent: boolean | null;
  notif_onroute_sent_at: string | null;
  pickup_latitude: number | null;
  pickup_longitude: number | null;
  rides: BookingRideData | null;
}

interface SearchForm {
  from: string;
  to: string;
  date: string;
  seats: number;
}

interface BookingForm {
  seats: number;
  notes: string;
}

// Extended profile type for auth context
interface AuthProfile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: string | null;
  average_rating?: number | null;
}

const PassengerApp: React.FC = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      
      toast({
        title: "Logged out successfully",
        description: "You have been signed out of your account"
      });
      
      navigate('/auth');
    } catch (error) {
      console.error('Error logging out:', error);
      toast({
        title: "Logout failed",
        description: "Failed to log out. Please try again.",
        variant: "destructive"
      });
    }
  };
  
  // State with explicit typing to avoid never[] issues
  const [rides, setRides] = useState<Ride[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [bookingLoading, setBookingLoading] = useState<boolean>(false);
  const [searchForm, setSearchForm] = useState<SearchForm>({
    from: '',
    to: '',
    date: '',
    seats: 1
  });
  const [selectedRide, setSelectedRide] = useState<Ride | null>(null);
  const [bookingForm, setBookingForm] = useState<BookingForm>({
    seats: 1,
    notes: ''
  });
  const [isBookingDialogOpen, setIsBookingDialogOpen] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);

  // Sample data for LiveLocationSharing demo
  const [currentLocation] = useState<{lat: number; lng: number}>({ lat: 18.5204, lng: 73.8567 });
  
  // Get active booking ID
  const activeBookingId = bookings.find(b => b.status === 'confirmed')?.id || null;

  useEffect(() => {
    fetchAllRides();
    fetchMyBookings();
  }, []);

  const fetchAllRides = async (): Promise<void> => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('rides')
        .select(`
          id,
          driver_id,
          from_city,
          to_city,
          departure_date,
          departure_time,
          pickup_point,
          price_per_seat,
          available_seats,
          is_active,
          notes,
          created_at,
          profiles:driver_id (
            id,
            full_name,
            phone,
            role,
            average_rating,
            total_ratings
          ),
          vehicles (
            car_model,
            car_type,
            color
          )
        `)
        .eq('is_active', true)
        .gte('departure_date', new Date().toISOString().split('T')[0])
        .order('departure_date', { ascending: true });

      if (error) {
        console.error('Supabase error:', error);
        throw error;
      }
      
      // Type assertion with proper handling
      const ridesData: Ride[] = (data || []).map((item: any) => ({
        id: item.id,
        driver_id: item.driver_id,
        from_city: item.from_city,
        to_city: item.to_city,
        departure_date: item.departure_date,
        departure_time: item.departure_time,
        pickup_point: item.pickup_point,
        price_per_seat: item.price_per_seat,
        available_seats: item.available_seats,
        is_active: item.is_active,
        notes: item.notes,
        created_at: item.created_at,
        profiles: item.profiles,
        vehicles: item.vehicles
      }));
      
      setRides(ridesData);
    } catch (error) {
      console.error('Error fetching rides:', error);
      toast({
        title: "Error",
        description: "Failed to fetch rides",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchMyBookings = async (): Promise<void> => {
    if (!profile?.id) return;
    
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          id,
          passenger_id,
          ride_id,
          seats_booked,
          total_price,
          passenger_notes,
          status,
          created_at,
          bulk_booking_id,
          is_bulk_booking,
          notif_15min_sent,
          notif_15min_sent_at,
          notif_1hr_sent,
          notif_1hr_sent_at,
          notif_30min_sent,
          notif_30min_sent_at,
          notif_5min_sent,
          notif_5min_sent_at,
          notif_onroute_sent,
          notif_onroute_sent_at,
          pickup_latitude,
          pickup_longitude,
          rides (
            from_city,
            to_city,
            departure_date,
            departure_time,
            pickup_point,
            profiles:driver_id (
              id,
              full_name,
              phone,
              role
            )
          )
        `)
        .eq('passenger_id', profile.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Supabase error:', error);
        throw error;
      }
      
      // Type assertion with proper handling
      const bookingsData: Booking[] = (data || []).map((item: any) => ({
        id: item.id,
        passenger_id: item.passenger_id,
        ride_id: item.ride_id,
        seats_booked: item.seats_booked,
        total_price: item.total_price,
        passenger_notes: item.passenger_notes,
        status: item.status as 'pending' | 'confirmed' | 'cancelled' | 'completed',
        created_at: item.created_at,
        bulk_booking_id: item.bulk_booking_id,
        is_bulk_booking: item.is_bulk_booking,
        notif_15min_sent: item.notif_15min_sent,
        notif_15min_sent_at: item.notif_15min_sent_at,
        notif_1hr_sent: item.notif_1hr_sent,
        notif_1hr_sent_at: item.notif_1hr_sent_at,
        notif_30min_sent: item.notif_30min_sent,
        notif_30min_sent_at: item.notif_30min_sent_at,
        notif_5min_sent: item.notif_5min_sent,
        notif_5min_sent_at: item.notif_5min_sent_at,
        notif_onroute_sent: item.notif_onroute_sent,
        notif_onroute_sent_at: item.notif_onroute_sent_at,
        pickup_latitude: item.pickup_latitude,
        pickup_longitude: item.pickup_longitude,
        rides: item.rides
      }));
      
      setBookings(bookingsData);
    } catch (error) {
      console.error('Error fetching bookings:', error);
    }
  };

  const handleBookRide = async (): Promise<void> => {
    if (!selectedRide || !profile?.id) return;
    
    setBookingLoading(true);
    try {
      const totalPrice = selectedRide.price_per_seat * bookingForm.seats;
      
      // Insert booking
      const { error: bookingError } = await supabase
        .from('bookings')
        .insert({
          passenger_id: profile.id,
          ride_id: selectedRide.id,
          seats_booked: bookingForm.seats,
          total_price: totalPrice,
          passenger_notes: bookingForm.notes || null,
          status: 'confirmed'
        });

      if (bookingError) throw bookingError;

      // Update available seats in the ride
      const { error: rideError } = await supabase
        .from('rides')
        .update({ 
          available_seats: selectedRide.available_seats - bookingForm.seats 
        })
        .eq('id', selectedRide.id);

      if (rideError) throw rideError;
      
      toast({
        title: "Booking Successful!",
        description: `Your booking for ${bookingForm.seats} seat(s) has been submitted.`
      });
      
      setIsBookingDialogOpen(false);
      setBookingForm({ seats: 1, notes: '' });
      setSelectedRide(null);
      await fetchMyBookings();
      await fetchAllRides(); // Refresh to update available seats
      
    } catch (error: unknown) {
      console.error('Error booking ride:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      toast({
        title: "Booking Failed",
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setBookingLoading(false);
    }
  };

  const handleSearch = async (): Promise<void> => {
    setLoading(true);
    try {
      let query = supabase
        .from('rides')
        .select(`
          id,
          driver_id,
          from_city,
          to_city,
          departure_date,
          departure_time,
          pickup_point,
          price_per_seat,
          available_seats,
          is_active,
          notes,
          created_at,
          profiles:driver_id (
            id,
            full_name,
            phone,
            role,
            average_rating,
            total_ratings
          ),
          vehicles (
            car_model,
            car_type,
            color
          )
        `)
        .eq('is_active', true)
        .gte('departure_date', new Date().toISOString().split('T')[0]);

      if (searchForm.from) {
        query = query.ilike('from_city', `%${searchForm.from}%`);
      }
      if (searchForm.to) {
        query = query.ilike('to_city', `%${searchForm.to}%`);
      }
      if (searchForm.date) {
        query = query.eq('departure_date', searchForm.date);
      }
      if (searchForm.seats) {
        query = query.gte('available_seats', searchForm.seats);
      }

      const { data, error } = await query.order('departure_date', { ascending: true });

      if (error) throw error;
      
      // Type assertion with proper handling
      const searchResults: Ride[] = (data || []).map((item: any) => ({
        id: item.id,
        driver_id: item.driver_id,
        from_city: item.from_city,
        to_city: item.to_city,
        departure_date: item.departure_date,
        departure_time: item.departure_time,
        pickup_point: item.pickup_point,
        price_per_seat: item.price_per_seat,
        available_seats: item.available_seats,
        is_active: item.is_active,
        notes: item.notes,
        created_at: item.created_at,
        profiles: item.profiles,
        vehicles: item.vehicles
      }));
      
      setRides(searchResults);
    } catch (error) {
      console.error('Error searching rides:', error);
      toast({
        title: "Error",
        description: "Failed to search rides",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  // Safe access to profile properties
  const profileWithRating = profile as AuthProfile & { average_rating?: number };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="border-b bg-gradient-to-r from-success/5 to-primary/5 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-40 shadow-sm">
          <div className="flex items-center justify-between p-4">
            <div className="flex items-center space-x-4">
              <Button variant="outline" size="sm" onClick={() => navigate('/')} className="border-primary/20 hover:bg-primary/10">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-success to-primary bg-clip-text text-transparent">Passenger Dashboard</h1>
                <p className="text-muted-foreground">Hello, {profile?.full_name || 'User'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/30 shadow-sm">
                {profile?.role || 'Passenger'}
              </Badge>
              {profileWithRating?.average_rating && (
                <div className="flex items-center gap-1 text-sm bg-gradient-to-r from-warning/10 to-warning/20 px-3 py-1.5 rounded-lg border border-warning/20 shadow-sm">
                  <Star className="h-4 w-4 fill-warning text-warning" />
                  <span className="font-medium text-warning-foreground">{profileWithRating.average_rating}</span>
                </div>
              )}
              <Button variant="outline" size="sm" onClick={handleLogout} className="border-destructive/20 hover:bg-destructive hover:text-destructive-foreground">
                <LogOut className="h-4 w-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="p-4">
          <Tabs defaultValue="search" className="space-y-6">
            <TabsList className="flex w-full justify-around bg-gradient-to-r from-muted/50 to-muted p-1 rounded-xl overflow-x-auto">
              <TabsTrigger value="search" className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-primary data-[state=active]:to-primary/80 data-[state=active]:text-white data-[state=active]:shadow-md">
                <Search className="h-4 w-4" />
                Find Rides
              </TabsTrigger>
              <TabsTrigger value="history" className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-secondary data-[state=active]:to-secondary/80 data-[state=active]:text-white data-[state=active]:shadow-md">
                <History className="h-4 w-4" />
                Trip History
              </TabsTrigger>
              <TabsTrigger value="tracking" className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-success data-[state=active]:to-success/80 data-[state=active]:text-white data-[state=active]:shadow-md">
                <Navigation className="h-4 w-4" />
                Live Tracking
              </TabsTrigger>
              <TabsTrigger value="emergency" className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-destructive data-[state=active]:to-destructive/80 data-[state=active]:text-white data-[state=active]:shadow-md">
                <Shield className="h-4 w-4" />
                Emergency
              </TabsTrigger>
              <TabsTrigger value="support" className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-warning data-[state=active]:to-warning/80 data-[state=active]:text-white data-[state=active]:shadow-md">
                <MessageSquare className="h-4 w-4" />
                Support
              </TabsTrigger>
              <TabsTrigger value="profile" className="flex items-center gap-2 data-[state=active]:bg-gradient-to-r data-[state=active]:from-accent data-[state=active]:to-accent/80 data-[state=active]:text-white data-[state=active]:shadow-md">
                <User className="h-4 w-4" />
                Profile
              </TabsTrigger>
            </TabsList>

            <TabsContent value="search" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Search className="mr-2 h-5 w-5" />
                    Search Rides
                  </CardTitle>
                  <CardDescription>Find rides that match your travel plans</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="from">From</Label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input 
                          id="from" 
                          placeholder="Departure city" 
                          className="pl-10"
                          value={searchForm.from}
                          onChange={(e) => setSearchForm(prev => ({ ...prev, from: e.target.value }))}
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="to">To</Label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input 
                          id="to" 
                          placeholder="Destination city" 
                          className="pl-10"
                          value={searchForm.to}
                          onChange={(e) => setSearchForm(prev => ({ ...prev, to: e.target.value }))}
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="date">Date</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className="w-full justify-start text-left font-normal"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {selectedDate ? format(selectedDate, "PPP") : "Select date"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <CalendarComponent
                            mode="single"
                            selected={selectedDate}
                            onSelect={(date) => {
                              setSelectedDate(date);
                              setSearchForm(prev => ({ 
                                ...prev, 
                                date: date ? format(date, "yyyy-MM-dd") : "" 
                              }));
                            }}
                            initialFocus
                            className="p-3 pointer-events-auto"
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="seats">Seats</Label>
                      <Input 
                        id="seats" 
                        type="number" 
                        placeholder="1" 
                        min="1" 
                        max="8"
                        value={searchForm.seats}
                        onChange={(e) => setSearchForm(prev => ({ ...prev, seats: parseInt(e.target.value) || 1 }))}
                      />
                    </div>
                  </div>
                  
                  <div className="mt-6 flex gap-4">
                    <Button onClick={handleSearch} disabled={loading} className="md:w-auto">
                      <Search className="mr-2 h-4 w-4" />
                      {loading ? 'Searching...' : 'Search Rides'}
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={fetchAllRides} 
                      disabled={loading}
                    >
                      Show All Rides
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div className="grid md:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Available Rides</CardTitle>
                    <CardDescription>
                      {rides.length > 0 ? `${rides.length} ride(s) available` : 'Recent rides matching your preferences'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {loading ? (
                      <div className="text-center py-8">
                        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
                        <p>Loading rides...</p>
                      </div>
                    ) : rides.length > 0 ? (
                      <div className="space-y-4">
                        {rides.map((ride: Ride) => (
                          <div key={ride.id} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
                            <div className="flex justify-between items-start mb-3">
                              <div className="flex-1">
                                <h3 className="font-semibold text-lg">
                                  {ride.from_city} → {ride.to_city}
                                </h3>
                                <div className="flex items-center gap-2 mt-1">
                                  <p className="text-sm text-muted-foreground">
                                    Driver: {ride.profiles?.full_name || 'Unknown'}
                                  </p>
                                  {ride.profiles?.average_rating && (
                                    <div className="flex items-center gap-1">
                                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                                      <span className="text-xs text-muted-foreground">
                                        {ride.profiles.average_rating} ({ride.profiles.total_ratings || 0})
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="text-right">
                                <p className="text-xl font-bold text-primary">₹{ride.price_per_seat}</p>
                                <p className="text-sm text-muted-foreground">per seat</p>
                              </div>
                            </div>
                        
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                              <div className="flex items-center">
                                <Calendar className="h-4 w-4 mr-2 text-muted-foreground" />
                                {new Date(ride.departure_date).toLocaleDateString()}
                              </div>
                              <div className="flex items-center">
                                <Clock className="h-4 w-4 mr-2 text-muted-foreground" />
                                {ride.departure_time}
                              </div>
                              <div className="flex items-center">
                                <Users className="h-4 w-4 mr-2 text-muted-foreground" />
                                {ride.available_seats} seats
                              </div>
                              <div className="flex items-center">
                                <MapPin className="h-4 w-4 mr-2 text-muted-foreground" />
                                {ride.pickup_point}
                              </div>
                            </div>
                        
                            {ride.vehicles && (
                              <div className="mt-3 pt-3 border-t">
                                <p className="text-sm text-muted-foreground">
                                  Vehicle: {ride.vehicles.car_model} ({ride.vehicles.car_type})
                                  {ride.vehicles.color && ` - ${ride.vehicles.color}`}
                                </p>
                              </div>
                            )}
                        
                            {ride.notes && (
                              <div className="mt-3">
                                <p className="text-sm">{ride.notes}</p>
                              </div>
                            )}
                        
                            <div className="mt-4 flex gap-2">
                              <Dialog open={isBookingDialogOpen} onOpenChange={setIsBookingDialogOpen}>
                                <DialogTrigger asChild>
                                  <Button 
                                    className="flex-1" 
                                    onClick={() => setSelectedRide(ride)}
                                  >
                                    Book This Ride
                                  </Button>
                                </DialogTrigger>
                                <DialogContent>
                                  <DialogHeader>
                                    <DialogTitle>Book Your Ride</DialogTitle>
                                    <DialogDescription>
                                      {selectedRide?.from_city} → {selectedRide?.to_city} on {selectedRide && new Date(selectedRide.departure_date).toLocaleDateString()}
                                    </DialogDescription>
                                  </DialogHeader>
                                  
                                  {/* Driver Profile in Booking Dialog */}
                                  {selectedRide && (
                                    <div className="bg-muted/50 rounded-lg p-4 mb-4">
                                      <h4 className="font-semibold mb-2">Driver Information</h4>
                                      <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                                          <span className="font-semibold text-primary text-lg">
                                            {selectedRide.profiles?.full_name?.charAt(0) || '?'}
                                          </span>
                                        </div>
                                        <div className="flex-1">
                                          <p className="font-medium">{selectedRide.profiles?.full_name || 'Unknown Driver'}</p>
                                          <div className="flex items-center gap-2 text-sm">
                                            {selectedRide.profiles?.average_rating && (
                                              <>
                                                <div className="flex items-center gap-1">
                                                  <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                                                  <span>{selectedRide.profiles.average_rating}</span>
                                                </div>
                                                <span className="text-muted-foreground">
                                                  ({selectedRide.profiles.total_ratings || 0} ratings)
                                                </span>
                                              </>
                                            )}
                                          </div>
                                          {selectedRide.profiles?.phone && (
                                            <p className="text-xs text-muted-foreground">
                                              {selectedRide.profiles.phone}
                                            </p>
                                          )}
                                        </div>
                                        <Button size="sm" variant="outline" 
                                          onClick={() => selectedRide.profiles?.phone && window.open(`tel:${selectedRide.profiles.phone}`)}>
                                          <Phone className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                              
                                  <div className="space-y-4">
                                    <div>
                                      <Label htmlFor="booking-seats">Number of Seats</Label>
                                      <Input
                                        id="booking-seats"
                                        type="number"
                                        min="1"
                                        max={selectedRide?.available_seats || 1}
                                        value={bookingForm.seats}
                                        onChange={(e) => setBookingForm(prev => ({ 
                                          ...prev, 
                                          seats: parseInt(e.target.value) || 1 
                                        }))}
                                      />
                                      <p className="text-sm text-muted-foreground mt-1">
                                        Available: {selectedRide?.available_seats} seats
                                      </p>
                                    </div>
                                
                                    <div>
                                      <Label htmlFor="booking-notes">Notes (Optional)</Label>
                                      <Textarea
                                        id="booking-notes"
                                        placeholder="Any special requirements or notes..."
                                        value={bookingForm.notes}
                                        onChange={(e) => setBookingForm(prev => ({ 
                                          ...prev, 
                                          notes: e.target.value 
                                        }))}
                                      />
                                    </div>
                                
                                    <div className="border-t pt-4">
                                      <div className="flex justify-between items-center">
                                        <span className="font-semibold">Total Price:</span>
                                        <span className="text-xl font-bold text-primary">
                                          ₹{selectedRide ? (selectedRide.price_per_seat * bookingForm.seats).toFixed(2) : '0.00'}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                              
                                  <DialogFooter>
                                    <Button 
                                      variant="outline" 
                                      onClick={() => setIsBookingDialogOpen(false)}
                                      disabled={bookingLoading}
                                    >
                                      Cancel
                                    </Button>
                                    <Button 
                                      onClick={handleBookRide}
                                      disabled={bookingLoading || bookingForm.seats > (selectedRide?.available_seats || 0)}
                                    >
                                      {bookingLoading ? 'Booking...' : 'Confirm Booking'}
                                    </Button>
                                  </DialogFooter>
                                </DialogContent>
                              </Dialog>
                              
                              <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => ride.profiles?.phone && window.open(`tel:${ride.profiles.phone}`)}
                              >
                                <Phone className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <Search className="mx-auto h-12 w-12 mb-4 opacity-50" />
                        <p>No rides found</p>
                        <p className="text-sm">Try searching for a specific route or check back later</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Recent Bookings</CardTitle>
                    <CardDescription>
                      {bookings.length > 0 ? `${bookings.length} booking(s)` : 'Your upcoming and past bookings'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {bookings.length > 0 ? (
                      <div className="space-y-4">
                        {bookings.slice(0, 3).map((booking: Booking) => (
                          <div key={booking.id} className="border rounded-lg p-4">
                            <div className="flex justify-between items-start mb-3">
                              <div>
                                <h3 className="font-semibold">
                                  {booking.rides?.from_city || 'Unknown'} → {booking.rides?.to_city || 'Unknown'}
                                </h3>
                                <p className="text-sm text-muted-foreground">
                                  Driver: {booking.rides?.profiles?.full_name || 'Unknown'}
                                </p>
                              </div>
                              <div className="text-right">
                                <span className={`px-2 py-1 rounded text-xs font-medium ${
                                  booking.status === 'confirmed' ? 'bg-green-100 text-green-800' :
                                  booking.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                                  booking.status === 'cancelled' ? 'bg-red-100 text-red-800' :
                                  'bg-blue-100 text-blue-800'
                                }`}>
                                  {booking.status}
                                </span>
                              </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              <div className="flex items-center">
                                <Calendar className="h-4 w-4 mr-2 text-muted-foreground" />
                                {booking.rides?.departure_date ? new Date(booking.rides.departure_date).toLocaleDateString() : 'Unknown date'}
                              </div>
                              <div className="flex items-center">
                                <Users className="h-4 w-4 mr-2 text-muted-foreground" />
                                {booking.seats_booked} seats
                              </div>
                            </div>
                            
                            <div className="mt-3 pt-3 border-t flex justify-between items-center">
                              <span className="text-sm font-medium">Total: ₹{booking.total_price}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <Clock className="mx-auto h-12 w-12 mb-4 opacity-50" />
                        <p>No bookings yet</p>
                        <p className="text-sm">Your bookings will appear here</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="history">
              <TripHistory />
            </TabsContent>

            <TabsContent value="tracking">
              {profile?.id && activeBookingId ? (
                <LiveLocationSharing 
                  bookingId={activeBookingId}
                  currentUserId={profile.id}
                  userType="passenger"
                  tripStatus="in_transit"
                  currentLocation={currentLocation}
                />
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Live Location Sharing</CardTitle>
                    <CardDescription>Track your active trips and share location for safety</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="text-center py-8 text-muted-foreground">
                      <Navigation className="mx-auto h-12 w-12 mb-4 opacity-50" />
                      <p>No active trips to track</p>
                      <p className="text-sm">Book a ride to see live tracking options</p>
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="emergency">
              <EmergencyContactsSOS />
            </TabsContent>

            <TabsContent value="support">
              <SupportChat />
            </TabsContent>

            <TabsContent value="profile">
              <PassengerProfile />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};

// Default export for the component
export default PassengerApp;

// Named export as well for flexibility
export { PassengerApp };