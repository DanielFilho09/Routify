import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TextInput, 
  TouchableOpacity, 
  ScrollView, 
  ActivityIndicator, 
  Linking, 
  SafeAreaView, 
  StatusBar,
  Platform,
  Alert
} from 'react-native';

const API_BASE = 'http://localhost:3000'; // Replace with local machine IP for testing on physical device

interface Stop {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  order: number;
}

interface Route {
  id: string;
  createdAt: string;
  totalDistance: number;
  totalTime: number;
  stops: Stop[];
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [completedStops, setCompletedStops] = useState<Record<string, boolean>>({});

  // Fetch routes when logged in
  useEffect(() => {
    if (token) {
      fetchRoutes();
    }
  }, [token]);

  const handleLogin = async () => {
    if (!email) {
      Alert.alert('Error', 'Please enter your email.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: email, name: name || undefined })
      });
      const data = await res.json();
      if (res.ok) {
        setToken(data.token);
      } else {
        Alert.alert('Login Failed', data.message || 'Error occurred.');
      }
    } catch (err) {
      Alert.alert('Connection Error', 'Cannot reach the backend server.');
    } finally {
      setLoading(false);
    }
  };

  const fetchRoutes = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/routes`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setRoutes(data);
      } else {
        Alert.alert('Error', 'Failed to fetch routes.');
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to load routes from server.');
    } finally {
      setLoading(false);
    }
  };

  const handleNavigate = (stop: Stop) => {
    const scheme = Platform.select({
      ios: 'maps:0,0?q=',
      android: 'google.navigation:q='
    });
    const latLng = `${stop.lat},${stop.lng}`;
    const label = encodeURIComponent(stop.name);
    
    const url = Platform.select({
      ios: `${scheme}${label}@${latLng}`,
      android: `${scheme}${latLng}`
    }) || `https://www.google.com/maps/search/?api=1&query=${latLng}`;

    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          Linking.openURL(url);
        } else {
          // Open web link fallback
          Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latLng}`);
        }
      })
      .catch(() => {
        Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latLng}`);
      });
  };

  const toggleStopCompleted = (stopId: string) => {
    setCompletedStops((prev) => ({
      ...prev,
      [stopId]: !prev[stopId]
    }));
  };

  const handleLogout = () => {
    setToken(null);
    setSelectedRoute(null);
    setRoutes([]);
    setCompletedStops({});
  };

  // RENDER LOGIN SCREEN
  if (!token) {
    return (
      <SafeAreaView style={styles.loginContainer}>
        <StatusBar barStyle="light-content" />
        <View style={styles.loginBox}>
          <Text style={styles.appLogo}>🧭</Text>
          <Text style={styles.loginTitle}>Routify Driver</Text>
          <Text style={styles.loginSubtitle}>Field Dispatch & Navigation Companion</Text>

          <View style={styles.inputContainer}>
            <Text style={styles.label}>EMAIL ADDRESS</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. driver@fortalezadist.com"
              placeholderTextColor="#64748b"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.label}>DRIVER NAME (OPTIONAL)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Francisco Silva"
              placeholderTextColor="#64748b"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
          </View>

          <TouchableOpacity style={styles.btnPrimary} onPress={handleLogin} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text style={styles.btnPrimaryText}>Start Driving Shift</Text>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // RENDER ROUTE DETAILS CHECKLIST VIEW
  if (selectedRoute) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.btnBack} onPress={() => setSelectedRoute(null)}>
            <Text style={styles.btnBackText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Active Shift Route</Text>
          <TouchableOpacity style={styles.btnLogoutSmall} onPress={handleLogout}>
            <Text style={styles.btnLogoutSmallText}>Exit</Text>
          </TouchableOpacity>
        </View>

        {/* Route Stats */}
        <View style={styles.routeHeader}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>STOPS</Text>
            <Text style={styles.statVal}>{selectedRoute.stops.length}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>DISTANCE</Text>
            <Text style={styles.statVal}>{selectedRoute.totalDistance} km</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>EST. TIME</Text>
            <Text style={styles.statVal}>{selectedRoute.totalTime}m</Text>
          </View>
        </View>

        {/* Checklist */}
        <ScrollView contentContainerStyle={styles.listContent}>
          {selectedRoute.stops.map((stop, index) => {
            const isCompleted = !!completedStops[stop.id];
            return (
              <View 
                key={stop.id} 
                style={[
                  styles.stopCard, 
                  isCompleted && styles.stopCardCompleted
                ]}
              >
                <TouchableOpacity 
                  style={styles.stopTextSection} 
                  onPress={() => toggleStopCompleted(stop.id)}
                >
                  <View style={[styles.stopNumber, index === 0 ? styles.stopNumberStart : isCompleted && styles.stopNumberCompleted]}>
                    <Text style={styles.stopNumberText}>{index === 0 ? '▶' : index}</Text>
                  </View>
                  <View style={styles.stopMeta}>
                    <Text style={[styles.stopName, isCompleted && styles.textLineThrough]}>{stop.name}</Text>
                    <Text style={[styles.stopAddress, isCompleted && styles.textLineThrough]}>{stop.address}</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={styles.btnNavigate} 
                  onPress={() => handleNavigate(stop)}
                >
                  <Text style={styles.btnNavigateText}>GO</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // RENDER ROUTES HISTORY / SELECTION LIST SCREEN
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Assigned Routes</Text>
        <TouchableOpacity style={styles.btnLogoutSmall} onPress={handleLogout}>
          <Text style={styles.btnLogoutSmallText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color="#6366f1" size="large" />
          <Text style={styles.loadingText}>Fetching available routes...</Text>
        </View>
      ) : routes.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>No routes assigned to your team.</Text>
          <TouchableOpacity style={styles.btnRefresh} onPress={fetchRoutes}>
            <Text style={styles.btnRefreshText}>Refresh Dashboard</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.listContent}>
          <Text style={styles.listTitle}>Select your optimized run:</Text>
          {routes.map((route) => (
            <TouchableOpacity 
              key={route.id} 
              style={styles.routeCard} 
              onPress={() => setSelectedRoute(route)}
            >
              <View>
                <Text style={styles.routeCardTitle}>
                  Run: {new Date(route.createdAt).toLocaleDateString()}
                </Text>
                <Text style={styles.routeCardMeta}>
                  {route.stops.length} checkpoints • {route.totalDistance} km
                </Text>
              </View>
              <Text style={styles.routeCardArrow}>→</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070a13',
  },
  loginContainer: {
    flex: 1,
    backgroundColor: '#070a13',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  loginBox: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#0f162a',
    borderRadius: 16,
    padding: 30,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center'
  },
  appLogo: {
    fontSize: 42,
    marginBottom: 10
  },
  loginTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#ffffff',
    fontFamily: Platform.OS === 'ios' ? 'Outfit' : 'sans-serif-medium'
  },
  loginSubtitle: {
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    marginBottom: 30,
    marginTop: 4
  },
  inputContainer: {
    width: '100%',
    marginBottom: 20
  },
  label: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#94a3b8',
    marginBottom: 8,
    letterSpacing: 1
  },
  input: {
    width: '100%',
    height: 48,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 8,
    borderColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    paddingHorizontal: 16,
    color: '#ffffff',
    fontSize: 14
  },
  btnPrimary: {
    width: '100%',
    height: 48,
    backgroundColor: '#6366f1',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    shadowColor: '#6366f1',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10
  },
  btnPrimaryText: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 15
  },
  header: {
    height: 60,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#0b0f19'
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  btnLogoutSmall: {
    padding: 8
  },
  btnLogoutSmallText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '600'
  },
  btnBack: {
    padding: 8
  },
  btnBackText: {
    color: '#6366f1',
    fontSize: 14,
    fontWeight: '600'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center'
  },
  loadingText: {
    marginTop: 12,
    color: '#94a3b8',
    fontSize: 14
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20
  },
  emptyText: {
    color: '#94a3b8',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 20
  },
  btnRefresh: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)'
  },
  btnRefreshText: {
    color: '#ffffff',
    fontWeight: '600'
  },
  listContent: {
    padding: 16
  },
  listTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#94a3b8',
    marginBottom: 16,
    textTransform: 'uppercase',
    letterSpacing: 1
  },
  routeCard: {
    backgroundColor: '#0f162a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  routeCardTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4
  },
  routeCardMeta: {
    color: '#94a3b8',
    fontSize: 13
  },
  routeCardArrow: {
    color: '#6366f1',
    fontSize: 20,
    fontWeight: 'bold'
  },
  routeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: '#0b0f19',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)'
  },
  statBox: {
    alignItems: 'center'
  },
  statLabel: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#94a3b8',
    marginBottom: 4,
    letterSpacing: 1
  },
  statVal: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#ffffff'
  },
  stopCard: {
    backgroundColor: '#0f162a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10
  },
  stopCardCompleted: {
    backgroundColor: 'rgba(15, 22, 42, 0.4)',
    borderColor: 'rgba(16, 185, 129, 0.15)'
  },
  stopTextSection: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10
  },
  stopNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12
  },
  stopNumberStart: {
    backgroundColor: '#10b981'
  },
  stopNumberCompleted: {
    backgroundColor: 'rgba(16,185,129,0.3)'
  },
  stopNumberText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: 'bold'
  },
  stopMeta: {
    flex: 1
  },
  stopName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 2
  },
  stopAddress: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 14
  },
  btnNavigate: {
    backgroundColor: '#6366f1',
    borderRadius: 8,
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center'
  },
  btnNavigateText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  textLineThrough: {
    textDecorationLine: 'line-through',
    color: '#475569'
  }
});
