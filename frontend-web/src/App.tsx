import React, { useState, useEffect, useRef } from 'react';
import { 
  Compass, 
  UploadCloud, 
  History, 
  Users, 
  LogOut, 
  MapPin, 
  AlertCircle, 
  ExternalLink, 
  Share2, 
  CheckCircle, 
  Plus, 
  Trash2, 
  FileSpreadsheet,
  AlertTriangle,
  Map as MapIcon,
  Clock,
  Layers,
  Sparkles,
  TrendingUp,
  UserCheck
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Tooltip } from 'react-leaflet';
import L from 'leaflet';

// Leaflet marker bug fix using HTML/CSS markers to ensure it renders correctly in Vite
const getStopIcon = (order: number) => L.divIcon({
  html: `<div style="background-color: #6366f1; color: white; border: 2px solid white; border-radius: 50%; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: bold; box-shadow: 0 2px 6px rgba(99,102,241,0.5); font-family: 'Outfit', sans-serif;">${order}</div>`,
  className: 'custom-stop-marker',
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});

const getStartIcon = () => L.divIcon({
  html: `<div style="background-color: #10b981; color: white; border: 2px solid white; border-radius: 50%; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: bold; box-shadow: 0 2px 8px rgba(16,185,129,0.5); font-family: 'Outfit', sans-serif;">▶</div>`,
  className: 'custom-start-marker',
  iconSize: [28, 28],
  iconAnchor: [14, 14]
});

const API_BASE = 'http://localhost:3000';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  organizationId: string | null;
}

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
  googleMapsUrl?: string;
}

interface OrgMember {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('token'));
  const [user, setUser] = useState<User | null>(null);
  
  // Navigation
  const [view, setView] = useState<'dashboard' | 'upload' | 'history' | 'route-details' | 'members'>('dashboard');
  
  // Lists
  const [routes, setRoutes] = useState<Route[]>([]);
  const [members, setMembers] = useState<OrgMember[]>([]);
  
  // Active states
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);
  const [orgName, setOrgName] = useState<string>('');
  
  // Upload Wizard states
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [previewStops, setPreviewStops] = useState<any[]>([]);
  const [uploadWarnings, setUploadWarnings] = useState<string[]>([]);
  const [uploadStep, setUploadStep] = useState<1 | 2>(1); // 1: Select, 2: Preview & Confirm
  const [isGeneratingRoute, setIsGeneratingRoute] = useState(false);

  // Authentication credentials states
  const [mockEmail, setMockEmail] = useState('');
  const [mockName, setMockName] = useState('');
  const [authError, setAuthError] = useState('');

  // Org settings
  const [newOrgName, setNewOrgName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteSuccess, setInviteSuccess] = useState('');
  const [inviteError, setInviteError] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load User Info when Token is present
  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
      fetchUserProfile();
    } else {
      localStorage.removeItem('token');
      setUser(null);
    }
  }, [token]);

  // Load contextual list based on view
  useEffect(() => {
    if (!user || !token || !user.organizationId) return;

    if (view === 'dashboard' || view === 'history') {
      fetchRouteHistory();
    }
    if (view === 'members') {
      fetchMembers();
    }
  }, [view, user, token]);

  const fetchUserProfile = async () => {
    try {
      // Decode JWT token locally for user metadata or get profile
      // We will perform a profile get check through routing check
      const res = await fetch(`${API_BASE}/routes`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      
      // We can extract user payload from JWT tokens
      const payload = JSON.parse(atob(token!.split('.')[1]));
      setUser({
        id: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split('@')[0],
        role: payload.role,
        organizationId: payload.organizationId
      });
    } catch (err) {
      handleLogout();
    }
  };

  const fetchRouteHistory = async () => {
    try {
      const res = await fetch(`${API_BASE}/routes`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setRoutes(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchMembers = async () => {
    try {
      const res = await fetch(`${API_BASE}/organization/members`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setMembers(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setView('dashboard');
    setSelectedRoute(null);
    setRoutes([]);
    setMembers([]);
    localStorage.removeItem('token');
  };

  const handleMockLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mockEmail) {
      setAuthError('Please enter an email.');
      return;
    }
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: mockEmail, name: mockName })
      });
      const data = await res.json();
      if (res.ok) {
        setToken(data.token);
      } else {
        setAuthError(data.message || 'Login failed.');
      }
    } catch (err) {
      setAuthError('Cannot connect to the server.');
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName) return;
    try {
      const res = await fetch(`${API_BASE}/organization`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ name: newOrgName })
      });
      const data = await res.json();
      if (res.ok) {
        // Refetch user profile to get new org ID
        await fetchUserProfile();
      } else {
        alert(data.message || 'Failed to create organization.');
      }
    } catch (err) {
      alert('Error creating organization.');
    }
  };

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteSuccess('');
    setInviteError('');
    if (!inviteEmail) return;

    try {
      const res = await fetch(`${API_BASE}/organization/invite`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ email: inviteEmail })
      });
      const data = await res.json();
      if (res.ok) {
        setInviteSuccess(`Successfully added ${inviteEmail} to your organization!`);
        setInviteEmail('');
        fetchMembers();
      } else {
        setInviteError(data.message || 'Invitation failed.');
      }
    } catch (err) {
      setInviteError('Failed to send invitation.');
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!confirm('Are you sure you want to remove this member?')) return;
    try {
      const res = await fetch(`${API_BASE}/organization/members/${memberId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        fetchMembers();
      } else {
        const data = await res.json();
        alert(data.message || 'Failed to remove member.');
      }
    } catch (err) {
      alert('Error removing member.');
    }
  };

  // Upload actions
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setUploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setUploadFile(e.target.files[0]);
    }
  };

  const handleUploadSpreadsheet = async () => {
    if (!uploadFile) return;
    setIsProcessingFile(true);
    setUploadWarnings([]);

    const formData = new FormData();
    formData.append('file', uploadFile);

    try {
      const res = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        setPreviewStops(data.stops);
        setUploadWarnings(data.warnings);
        setUploadStep(2);
      } else {
        alert(data.message || 'Failed to process spreadsheet.');
      }
    } catch (err) {
      alert('Connection error occurred while parsing the file.');
    } finally {
      setIsProcessingFile(false);
    }
  };

  const handleGenerateRoute = async () => {
    if (previewStops.length === 0) return;
    setIsGeneratingRoute(true);

    try {
      const res = await fetch(`${API_BASE}/routes/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ stops: previewStops })
      });
      const data = await res.json();
      if (res.ok) {
        setSelectedRoute(data);
        setView('route-details');
        // Reset upload wizard
        setUploadFile(null);
        setPreviewStops([]);
        setUploadStep(1);
      } else {
        alert(data.message || 'Optimization error.');
      }
    } catch (err) {
      alert('Connection error during optimization.');
    } finally {
      setIsGeneratingRoute(false);
    }
  };

  const handleWhatsAppShare = (route: Route) => {
    const message = `*Routify - Optimized Delivery Schedule*\n\n` +
      `📅 Generated: ${new Date(route.createdAt).toLocaleDateString()}\n` +
      `🏁 Total Stops: ${route.stops.length}\n` +
      `🛣️ Total Distance: ${route.totalDistance} km\n` +
      `⏱️ Est. Duration: ${route.totalTime} mins\n\n` +
      `*Checkpoints:*\n` +
      route.stops.map((s, i) => `${i + 1}. ${s.name} - ${s.address}`).join('\n') +
      `\n\n🗺️ Open Navigation Link:\n${route.googleMapsUrl}`;

    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`, '_blank');
  };

  // Render Functions
  if (!token) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '20px' }}>
        <div className="glass-panel animate-fade-in" style={{ width: '100%', maxWidth: '440px', padding: '40px', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ display: 'inline-flex', padding: '16px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '24px', marginBottom: '24px' }}>
            <Compass size={40} style={{ stroke: 'url(#gradient-primary)' }} />
            <svg width="0" height="0"><defs><linearGradient id="gradient-primary" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#6366f1" /><stop offset="100%" stopColor="#ec4899" /></linearGradient></defs></svg>
          </div>
          
          <h1 style={{ fontSize: '32px', marginBottom: '8px', background: 'var(--gradient-brand)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Routify</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '15px', marginBottom: '32px' }}>AI Route Optimization & Dispatch SaaS</p>

          <form onSubmit={handleMockLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
            {authError && (
              <div style={{ padding: '12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '8px', color: '#fca5a5', fontSize: '13px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                <AlertCircle size={16} />
                <span>{authError}</span>
              </div>
            )}
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Email Address</label>
              <input 
                type="email" 
                placeholder="e.g. admin@fortalezadistribution.com" 
                value={mockEmail} 
                onChange={(e) => setMockEmail(e.target.value)} 
                className="input-field"
                required
              />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Full Name (Optional)</label>
              <input 
                type="text" 
                placeholder="e.g. Daniel Abreu" 
                value={mockName} 
                onChange={(e) => setMockName(e.target.value)} 
                className="input-field"
              />
            </div>
            <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '8px' }}>
              Sign In with Developer Sandbox
            </button>
            
            <div style={{ position: 'relative', textAlign: 'center', margin: '12px 0' }}>
              <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)' }} />
              <span style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', padding: '0 12px', background: 'var(--bg-surface-solid)', color: 'var(--text-muted)', fontSize: '11px', textTransform: 'uppercase' }}>OAuth Integration</span>
            </div>

            <button type="button" disabled className="btn-secondary" style={{ width: '100%', cursor: 'not-allowed', color: 'rgba(255,255,255,0.3)', borderColor: 'transparent' }}>
              Sign In with Google Cloud
            </button>
          </form>
        </div>
      </div>
    );
  }

  // User has logged in, check if they have an organization
  if (user && !user.organizationId) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', padding: '20px' }}>
        <div className="glass-panel animate-fade-in" style={{ width: '100%', maxWidth: '480px', padding: '40px', textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', padding: '16px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '24px', marginBottom: '24px' }}>
            <Users size={40} style={{ color: 'var(--accent-primary)' }} />
          </div>
          
          <h2 style={{ fontSize: '24px', marginBottom: '12px' }}>Setup Your Organization</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '32px', lineHeight: 1.6 }}>
            Routify operates on an organization-level tenant workspace. Create a company namespace to optimization routes, upload delivery sheets, and dispatch instructions to field agents.
          </p>

          <form onSubmit={handleCreateOrg} style={{ display: 'flex', flexDirection: 'column', gap: '16px', textAlign: 'left' }}>
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px', fontWeight: 600, textTransform: 'uppercase' }}>Organization Name</label>
              <input 
                type="text" 
                placeholder="e.g. Logistica Ceara Ltda" 
                value={newOrgName} 
                onChange={(e) => setNewOrgName(e.target.value)} 
                className="input-field"
                required
              />
            </div>
            <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '8px' }}>
              Create Organization (Free Plan)
            </button>
            
            <button type="button" onClick={handleLogout} className="btn-secondary" style={{ width: '100%' }}>
              <LogOut size={16} /> Sign Out
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Main Dashboard Workspace Layout
  return (
    <div className="dashboard-grid">
      {/* Sidebar Panel */}
      <aside style={{ background: 'rgba(11, 15, 25, 0.8)', borderRight: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '32px 24px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '48px' }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }} onClick={() => setView('dashboard')}>
            <div style={{ background: 'var(--gradient-brand)', padding: '8px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Compass size={22} style={{ color: 'white' }} />
            </div>
            <span style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'var(--font-heading)', background: 'var(--gradient-brand)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Routify</span>
          </div>

          {/* Navigation Links */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button 
              onClick={() => setView('dashboard')}
              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', background: view === 'dashboard' ? 'rgba(99, 102, 241, 0.1)' : 'transparent', border: 'none', borderRadius: '10px', color: view === 'dashboard' ? 'var(--text-main)' : 'var(--text-muted)', fontFamily: 'var(--font-body)', fontWeight: view === 'dashboard' ? 600 : 400, textAlign: 'left', cursor: 'pointer', transition: 'var(--transition-fast)' }}
            >
              <Layers size={18} style={{ color: view === 'dashboard' ? 'var(--accent-primary)' : 'var(--text-muted)' }} />
              <span>Dashboard</span>
            </button>
            <button 
              onClick={() => { setView('upload'); setUploadStep(1); setUploadFile(null); setPreviewStops([]); }}
              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', background: view === 'upload' ? 'rgba(99, 102, 241, 0.1)' : 'transparent', border: 'none', borderRadius: '10px', color: view === 'upload' ? 'var(--text-main)' : 'var(--text-muted)', fontFamily: 'var(--font-body)', fontWeight: view === 'upload' ? 600 : 400, textAlign: 'left', cursor: 'pointer', transition: 'var(--transition-fast)' }}
            >
              <UploadCloud size={18} style={{ color: view === 'upload' ? 'var(--accent-primary)' : 'var(--text-muted)' }} />
              <span>Optimize Route</span>
            </button>
            <button 
              onClick={() => setView('history')}
              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', background: view === 'history' ? 'rgba(99, 102, 241, 0.1)' : 'transparent', border: 'none', borderRadius: '10px', color: view === 'history' ? 'var(--text-main)' : 'var(--text-muted)', fontFamily: 'var(--font-body)', fontWeight: view === 'history' ? 600 : 400, textAlign: 'left', cursor: 'pointer', transition: 'var(--transition-fast)' }}
            >
              <History size={18} style={{ color: view === 'history' ? 'var(--accent-primary)' : 'var(--text-muted)' }} />
              <span>History</span>
            </button>
            <button 
              onClick={() => setView('members')}
              style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', background: view === 'members' ? 'rgba(99, 102, 241, 0.1)' : 'transparent', border: 'none', borderRadius: '10px', color: view === 'members' ? 'var(--text-main)' : 'var(--text-muted)', fontFamily: 'var(--font-body)', fontWeight: view === 'members' ? 600 : 400, textAlign: 'left', cursor: 'pointer', transition: 'var(--transition-fast)' }}
            >
              <Users size={18} style={{ color: view === 'members' ? 'var(--accent-primary)' : 'var(--text-muted)' }} />
              <span>Manage Team</span>
            </button>
          </nav>
        </div>

        {/* User Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'var(--gradient-brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '14px' }}>
              {user?.name.substring(0,2).toUpperCase()}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', width: 'calc(100% - 50px)' }}>
              <span style={{ fontSize: '14px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.email}</span>
            </div>
          </div>

          <button onClick={handleLogout} className="btn-secondary" style={{ width: '100%', padding: '10px', fontSize: '13px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main style={{ padding: '40px 60px', overflowY: 'auto', maxHeight: '100vh' }}>
        
        {/* VIEW: DASHBOARD STATS */}
        {view === 'dashboard' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '40px' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h1 style={{ fontSize: '28px', marginBottom: '6px' }}>Operations Control Room</h1>
                <p style={{ color: 'var(--text-muted)' }}>Welcome to Routify. Dispatching routes across Fortaleza, CE.</p>
              </div>
              <button onClick={() => setView('upload')} className="btn-primary">
                <Plus size={18} />
                <span>Optimize New Fleet</span>
              </button>
            </div>

            {/* Quick Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '24px' }}>
              <div className="glass-panel" style={{ padding: '24px', display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div style={{ padding: '14px', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '12px', color: 'var(--accent-primary)' }}>
                  <MapIcon size={24} />
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', fontWeight: 500 }}>Active Routes</span>
                  <span style={{ fontSize: '28px', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>{routes.length}</span>
                </div>
              </div>

              <div className="glass-panel" style={{ padding: '24px', display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div style={{ padding: '14px', background: 'rgba(236, 72, 153, 0.1)', borderRadius: '12px', color: 'var(--accent-secondary)' }}>
                  <TrendingUp size={24} />
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', fontWeight: 500 }}>Total Dist. Saved</span>
                  <span style={{ fontSize: '28px', fontWeight: 700, fontFamily: 'var(--font-heading)' }}>
                    {Math.round(routes.reduce((acc, curr) => acc + curr.totalDistance, 0))} km
                  </span>
                </div>
              </div>

              <div className="glass-panel" style={{ padding: '24px', display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div style={{ padding: '14px', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '12px', color: 'var(--accent-emerald)' }}>
                  <Sparkles size={24} />
                </div>
                <div>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', fontWeight: 500 }}>Subscription Plan</span>
                  <span style={{ fontSize: '20px', fontWeight: 700, fontFamily: 'var(--font-heading)', color: 'var(--accent-emerald)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Free Plan</span>
                </div>
              </div>
            </div>

            {/* Quick List - Recent Routes */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <h2 style={{ fontSize: '20px' }}>Recent Calculations</h2>
              
              {routes.length === 0 ? (
                <div className="glass-panel" style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <FileSpreadsheet size={48} style={{ strokeWidth: 1, marginBottom: '16px', opacity: 0.5 }} />
                  <p style={{ marginBottom: '16px' }}>No routes generated yet. Drag & drop a spreadsheet to start.</p>
                  <button onClick={() => setView('upload')} className="btn-secondary">Get Started</button>
                </div>
              ) : (
                <div className="glass-panel" style={{ overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.1)' }}>
                        <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Creation Date</th>
                        <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Stops Count</th>
                        <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Distance</th>
                        <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Est. Time</th>
                        <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routes.slice(0, 5).map((route) => (
                        <tr key={route.id} style={{ borderBottom: '1px solid var(--border-color)', cursor: 'pointer' }} onClick={() => { setSelectedRoute(route); setView('route-details'); }}>
                          <td style={{ padding: '16px 24px', fontWeight: 500 }}>{new Date(route.createdAt).toLocaleDateString()} {new Date(route.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                          <td style={{ padding: '16px 24px' }}>{route.stops.length} Checkpoints</td>
                          <td style={{ padding: '16px 24px' }}>{route.totalDistance} km</td>
                          <td style={{ padding: '16px 24px' }}>{route.totalTime} mins</td>
                          <td style={{ padding: '16px 24px', textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                              <button onClick={() => { setSelectedRoute(route); setView('route-details'); }} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>View Map</button>
                              <button onClick={() => handleWhatsAppShare(route)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px', color: 'var(--accent-emerald)' }}>
                                <Share2 size={12} /> Share
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW: SPREADSHEET UPLOAD & WIZARD */}
        {view === 'upload' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px', maxWidth: '800px', margin: '0 auto' }}>
            <div>
              <h1 style={{ fontSize: '28px', marginBottom: '6px' }}>Route Optimization Wizard</h1>
              <p style={{ color: 'var(--text-muted)' }}>Generate high-efficiency routes with Nearest-Neighbor + 2-opt search heuristics.</p>
            </div>

            {uploadStep === 1 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div 
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-panel"
                  style={{
                    border: uploadFile ? '2px dashed var(--accent-primary)' : '2px dashed var(--border-color)',
                    padding: '60px 40px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    background: uploadFile ? 'rgba(99, 102, 241, 0.03)' : 'rgba(15, 22, 42, 0.3)',
                    transition: 'var(--transition-smooth)'
                  }}
                >
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileSelect} 
                    accept=".csv,.xlsx,.xls" 
                    style={{ display: 'none' }} 
                  />
                  <UploadCloud size={48} style={{ color: uploadFile ? 'var(--accent-primary)' : 'var(--text-muted)', marginBottom: '16px', transition: 'var(--transition-smooth)' }} />
                  {uploadFile ? (
                    <div>
                      <h3 style={{ fontSize: '18px', marginBottom: '8px', color: 'var(--text-main)' }}>{uploadFile.name}</h3>
                      <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Click or drop another file to replace</p>
                    </div>
                  ) : (
                    <div>
                      <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>Drag & Drop Spreadsheet Here</h3>
                      <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '24px' }}>Supports CSV or Excel (.xlsx) files containing address checkpoints</p>
                      <button type="button" className="btn-secondary">Browse Files</button>
                    </div>
                  )}
                </div>

                {/* Developer Instructions / Template help */}
                <div className="glass-panel" style={{ padding: '24px', background: 'rgba(99, 102, 241, 0.05)', display: 'flex', gap: '16px' }}>
                  <AlertCircle size={20} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                  <div>
                    <h4 style={{ fontSize: '14px', marginBottom: '4px', fontWeight: 600 }}>Spreadsheet Columns Template Helper</h4>
                    <p style={{ color: 'var(--text-muted)', fontSize: '13px', lineHeight: 1.5 }}>
                      Ensure your sheet has readable headers like **Nome (Name)** and **Endereço (Address)**. Additional fields like Bairro (Neighborhood) or CEP (Zip Code) will automatically be parsed to improve Fortaleza, CE geocoding precision.
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px' }}>
                  <button onClick={() => setView('dashboard')} className="btn-secondary">Cancel</button>
                  <button 
                    onClick={handleUploadSpreadsheet}
                    disabled={!uploadFile || isProcessingFile}
                    className="btn-primary"
                    style={{ opacity: (!uploadFile || isProcessingFile) ? 0.5 : 1, cursor: (!uploadFile || isProcessingFile) ? 'not-allowed' : 'pointer' }}
                  >
                    {isProcessingFile ? (
                      <>
                        <div className="spinner" style={{ width: '16px', height: '16px' }}></div>
                        <span>Processing File...</span>
                      </>
                    ) : (
                      <span>Parse Addresses & Geocode</span>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              // STEP 2: PREVIEW STOPS & WARNINGS (INTELLIGENCE LAYER DISPLAY)
              <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                
                {/* Warnings / Insights Box */}
                {uploadWarnings.length > 0 && (
                  <div className="glass-panel animate-fade-in" style={{ padding: '20px 24px', background: 'rgba(245, 158, 11, 0.08)', borderColor: 'rgba(245, 158, 11, 0.25)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', color: 'var(--accent-amber)' }}>
                      <AlertTriangle size={18} />
                      <h4 style={{ fontWeight: 600, fontSize: '15px' }}>Intelligence Layer Analytics & Warnings</h4>
                    </div>
                    <ul style={{ listStyleType: 'disc', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {uploadWarnings.map((warning, index) => (
                        <li key={index} style={{ fontSize: '13px', color: 'rgba(245, 158, 11, 0.9)', lineHeight: 1.4 }}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Stops Preview Table */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h3 style={{ fontSize: '18px' }}>Geocoded Checkpoints Preview ({previewStops.length} items)</h3>
                  
                  <div className="glass-panel" style={{ maxHeight: '350px', overflowY: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'rgba(0,0,0,0.1)', borderBottom: '1px solid var(--border-color)', position: 'sticky', top: 0, zIndex: 1 }}>
                          <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontWeight: 500 }}>Name</th>
                          <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontWeight: 500 }}>Address</th>
                          <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontWeight: 500 }}>Latitude</th>
                          <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontWeight: 500 }}>Longitude</th>
                          <th style={{ padding: '12px 16px', color: 'var(--text-muted)', fontWeight: 500, textAlign: 'right' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {previewStops.map((stop, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '12px 16px', fontWeight: 600 }}>{stop.name}</td>
                            <td style={{ padding: '12px 16px', color: 'var(--text-muted)' }}>{stop.address}</td>
                            <td style={{ padding: '12px 16px', fontFamily: 'monospace' }}>{stop.lat.toFixed(6)}</td>
                            <td style={{ padding: '12px 16px', fontFamily: 'monospace' }}>{stop.lng.toFixed(6)}</td>
                            <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                              <span style={{ background: 'rgba(16, 185, 129, 0.1)', color: 'var(--accent-emerald)', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 500 }}>GEOCODED</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button onClick={() => setUploadStep(1)} className="btn-secondary">Back to Upload</button>
                  <button 
                    onClick={handleGenerateRoute}
                    disabled={isGeneratingRoute}
                    className="btn-primary"
                    style={{ opacity: isGeneratingRoute ? 0.5 : 1, cursor: isGeneratingRoute ? 'not-allowed' : 'pointer' }}
                  >
                    {isGeneratingRoute ? (
                      <>
                        <div className="spinner" style={{ width: '16px', height: '16px' }}></div>
                        <span>Calculating TSP Route (2-opt)...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={16} />
                        <span>Run Optimization Engine</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VIEW: HISTORIC ROUTES */}
        {view === 'history' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
            <div>
              <h1 style={{ fontSize: '28px', marginBottom: '6px' }}>Calculation History</h1>
              <p style={{ color: 'var(--text-muted)' }}>Overview of all past travel route structures in your organization.</p>
            </div>

            {routes.length === 0 ? (
              <div className="glass-panel" style={{ padding: '60px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <History size={48} style={{ strokeWidth: 1, marginBottom: '16px', opacity: 0.5 }} />
                <p>No optimization history discovered.</p>
              </div>
            ) : (
              <div className="glass-panel" style={{ overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.1)' }}>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Calculated Date</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Route ID</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Stops Count</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Total Distance</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Est. Time</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {routes.map((route) => (
                      <tr key={route.id} style={{ borderBottom: '1px solid var(--border-color)', cursor: 'pointer' }} onClick={() => { setSelectedRoute(route); setView('route-details'); }}>
                        <td style={{ padding: '16px 24px', fontWeight: 600 }}>{new Date(route.createdAt).toLocaleDateString()} {new Date(route.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                        <td style={{ padding: '16px 24px', fontFamily: 'monospace', fontSize: '12px', color: 'var(--text-muted)' }}>{route.id.substring(0,8)}...</td>
                        <td style={{ padding: '16px 24px' }}>{route.stops.length} Checkpoints</td>
                        <td style={{ padding: '16px 24px' }}>{route.totalDistance} km</td>
                        <td style={{ padding: '16px 24px' }}>{route.totalTime} mins</td>
                        <td style={{ padding: '16px 24px', textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                            <button onClick={() => { setSelectedRoute(route); setView('route-details'); }} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px' }}>Open Map</button>
                            <button onClick={() => handleWhatsAppShare(route)} className="btn-secondary" style={{ padding: '6px 12px', fontSize: '12px', color: 'var(--accent-emerald)' }}>
                              <Share2 size={12} /> Share
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* VIEW: MEMBERS & INVITES */}
        {view === 'members' && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px', maxWidth: '800px' }}>
            <div>
              <h1 style={{ fontSize: '28px', marginBottom: '6px' }}>Organization Workspace</h1>
              <p style={{ color: 'var(--text-muted)' }}>Manage user members, roles, permissions, and settings.</p>
            </div>

            {/* Invite Form */}
            {user?.role === 'ADMIN' && (
              <div className="glass-panel" style={{ padding: '28px' }}>
                <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>Invite New Team Member</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '20px' }}>Add drivers, dispatchers, or operation assistants. They will join as regular users.</p>
                
                <form onSubmit={handleInviteUser} style={{ display: 'flex', gap: '16px' }}>
                  <input 
                    type="email" 
                    placeholder="e.g. driver@fortalezadistribution.com" 
                    value={inviteEmail} 
                    onChange={(e) => setInviteEmail(e.target.value)} 
                    className="input-field"
                    style={{ flex: 1 }}
                    required
                  />
                  <button type="submit" className="btn-primary">
                    <UserCheck size={16} />
                    <span>Add Member</span>
                  </button>
                </form>

                {inviteSuccess && <p style={{ color: 'var(--accent-emerald)', fontSize: '13px', marginTop: '12px' }}>{inviteSuccess}</p>}
                {inviteError && <p style={{ color: 'var(--accent-danger)', fontSize: '13px', marginTop: '12px' }}>{inviteError}</p>}
              </div>
            )}

            {/* Members List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h3 style={{ fontSize: '18px' }}>Active Members ({members.length})</h3>
              
              <div className="glass-panel" style={{ overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(0,0,0,0.1)' }}>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Name</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Email</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500 }}>Role</th>
                      <th style={{ padding: '16px 24px', color: 'var(--text-muted)', fontWeight: 500, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((member) => (
                      <tr key={member.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '16px 24px', fontWeight: 600 }}>{member.name}</td>
                        <td style={{ padding: '16px 24px', color: 'var(--text-muted)' }}>{member.email}</td>
                        <td style={{ padding: '16px 24px' }}>
                          <span style={{
                            background: member.role === 'ADMIN' ? 'rgba(99, 102, 241, 0.15)' : 'rgba(255,255,255,0.05)',
                            color: member.role === 'ADMIN' ? 'var(--accent-primary)' : 'var(--text-muted)',
                            padding: '3px 10px',
                            borderRadius: '12px',
                            fontSize: '11px',
                            fontWeight: 600
                          }}>
                            {member.role}
                          </span>
                        </td>
                        <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                          {user?.role === 'ADMIN' && member.id !== user.id && (
                            <button 
                              onClick={() => handleRemoveMember(member.id)} 
                              className="btn-secondary" 
                              style={{ padding: '6px', color: 'var(--accent-danger)', borderColor: 'transparent', background: 'transparent' }}
                              title="Kick member"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* VIEW: ROUTE DETAILS (MAP VIEWING) */}
        {view === 'route-details' && selectedRoute && (
          <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '32px', height: 'calc(100vh - 120px)' }}>
            
            {/* Header Controls */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h1 style={{ fontSize: '26px', marginBottom: '6px' }}>Optimized Route Dispatch</h1>
                <p style={{ color: 'var(--text-muted)' }}>Calculated: {new Date(selectedRoute.createdAt).toLocaleString()}</p>
              </div>
              <div style={{ display: 'flex', gap: '12px' }}>
                <button onClick={() => setView('history')} className="btn-secondary">Back to History</button>
                <button onClick={() => handleWhatsAppShare(selectedRoute)} className="btn-primary" style={{ background: 'var(--accent-emerald)', boxShadow: '0 4px 15px rgba(16, 185, 129, 0.3)' }}>
                  <Share2 size={16} />
                  <span>Send to Driver (WhatsApp)</span>
                </button>
              </div>
            </div>

            {/* Split Layout: Metrics -> Map + Stops */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: '24px', height: '100%', minHeight: 0 }}>
              
              {/* Left Column: Metrics & Leaflet Map */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', height: '100%' }}>
                
                {/* Micro metrics panel */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                  <div className="glass-panel" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Compass size={20} style={{ color: 'var(--accent-primary)' }} />
                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>Total Distance</span>
                      <span style={{ fontSize: '18px', fontWeight: 700 }}>{selectedRoute.totalDistance} km</span>
                    </div>
                  </div>
                  <div className="glass-panel" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Clock size={20} style={{ color: 'var(--accent-secondary)' }} />
                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block' }}>Est. Shift Duration</span>
                      <span style={{ fontSize: '18px', fontWeight: 700 }}>{selectedRoute.totalTime} mins</span>
                    </div>
                  </div>
                </div>

                {/* Map Wrapper */}
                <div style={{ flex: 1, position: 'relative', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                  {selectedRoute.stops.length > 0 && typeof window !== 'undefined' && (
                    <MapContainer 
                      center={[selectedRoute.stops[0].lat, selectedRoute.stops[0].lng]} 
                      zoom={13} 
                      style={{ width: '100%', height: '100%' }}
                    >
                      <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        // Dark theme tile overlay configuration
                      />
                      {/* Polyline Path */}
                      <Polyline
                        positions={selectedRoute.stops.map(s => [s.lat, s.lng] as [number, number]).concat([[selectedRoute.stops[0].lat, selectedRoute.stops[0].lng]])}
                        color="#6366f1"
                        weight={4}
                        opacity={0.8}
                        dashArray="8, 8"
                      />
                      {/* Markers */}
                      {selectedRoute.stops.map((stop, index) => (
                        <Marker 
                          key={stop.id} 
                          position={[stop.lat, stop.lng]}
                          icon={index === 0 ? getStartIcon() : getStopIcon(index)}
                        >
                          <Popup>
                            <div style={{ fontFamily: 'var(--font-body)', fontSize: '12px' }}>
                              <strong style={{ color: 'white', display: 'block', marginBottom: '4px' }}>Stop #{index} - {stop.name}</strong>
                              <span style={{ color: 'var(--text-muted)' }}>{stop.address}</span>
                            </div>
                          </Popup>
                          <Tooltip direction="top" offset={[0, -12]} opacity={0.95} permanent={true}>
                            <span style={{ fontWeight: 600, fontSize: '11px', color: '#1e293b', fontFamily: 'var(--font-body)' }}>
                              {index === 0 ? `▶ ${stop.name}` : `#${index} - ${stop.name}`}
                            </span>
                          </Tooltip>
                        </Marker>
                      ))}
                    </MapContainer>
                  )}
                </div>
              </div>

              {/* Right Column: Ordered Stops Card Checklist */}
              <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
                <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '16px' }}>Stops Sequence Checklist</h3>
                  <a href={selectedRoute.googleMapsUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary" style={{ padding: '6px 12px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <span>Directions</span>
                    <ExternalLink size={10} />
                  </a>
                </div>
                
                <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {selectedRoute.stops.map((stop, index) => (
                    <div 
                      key={stop.id}
                      style={{
                        display: 'flex',
                        gap: '12px',
                        padding: '12px 14px',
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '10px',
                        transition: 'var(--transition-fast)'
                      }}
                    >
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: '20px',
                        height: '20px',
                        background: index === 0 ? 'var(--accent-emerald)' : 'var(--accent-primary)',
                        color: 'white',
                        borderRadius: '50%',
                        fontSize: '10px',
                        fontWeight: 'bold',
                        flexShrink: 0
                      }}>
                        {index === 0 ? '▶' : index}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>{stop.name}</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.4 }}>{stop.address}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>

          </div>
        )}

      </main>
    </div>
  );
}
