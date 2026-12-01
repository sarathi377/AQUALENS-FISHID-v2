import { useState, useEffect } from 'react';
import {
  User, Mail, Phone, MapPin, FileText, Camera, Edit3, Save, X,
  Fish, Clock, Shield, LogOut, ChevronRight, Award, Trash2
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface UserProfileProps {
  currentUser: { name: string; email: string; role?: string };
  scanHistory: any[];
  onLogout: () => void;
  onClearHistory: () => void;
}

export default function UserProfile({ currentUser, scanHistory, onLogout, onClearHistory }: UserProfileProps) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  // Load full profile from storage
  const getStoredProfile = () => {
    const users: any[] = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
    return users.find((u: any) => u.email === currentUser.email) || {};
  };

  const [profile, setProfile] = useState(() => {
    const p = getStoredProfile();
    return {
      name: p.name || currentUser.name,
      email: p.email || currentUser.email,
      phone: p.phone || '',
      location: p.location || '',
      bio: p.bio || '',
      joinedAt: p.joinedAt || new Date().toISOString(),
      role: p.role || currentUser.role || 'user',
      totalScans: p.totalScans || 0,
    };
  });

  const [editForm, setEditForm] = useState({ ...profile });

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !currentUser.email) return;
    supabase
      .from('profiles')
      .select('name, email, phone, location, bio, joined_at, role, total_scans')
      .eq('email', currentUser.email)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const synced = {
            name: data.name || currentUser.name,
            email: data.email || currentUser.email,
            phone: data.phone || '',
            location: data.location || '',
            bio: data.bio || '',
            joinedAt: data.joined_at || new Date().toISOString(),
            role: data.role || currentUser.role || 'user',
            totalScans: data.total_scans || 0,
          };
          setProfile(synced);
          setEditForm(synced);
        }
      });
  }, [currentUser.email]);

  const saveProfile = async () => {
    const users: any[] = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
    const idx = users.findIndex((u: any) => u.email === currentUser.email);
    if (idx !== -1) {
      users[idx] = { ...users[idx], ...editForm };
      localStorage.setItem('aqualens_users', JSON.stringify(users));
    }

    if (isSupabaseConfigured && supabase) {
      await supabase
        .from('profiles')
        .update({
          name: editForm.name,
          phone: editForm.phone,
          location: editForm.location,
          bio: editForm.bio,
          updated_at: new Date().toISOString(),
        })
        .eq('email', currentUser.email);
    }

    setProfile({ ...editForm });
    setEditing(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name)}&background=0ea5e9&color=fff&size=128&bold=true`;

  const totalScans = scanHistory.length;
  const joinDate = new Date(profile.joinedAt).toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });

  const badges = [
    { label: 'Marine Explorer', color: 'from-cyan-500 to-blue-600', earned: totalScans >= 1 },
    { label: 'Fish Detective', color: 'from-purple-500 to-pink-600', earned: totalScans >= 5 },
    { label: 'Ocean Master', color: 'from-amber-500 to-orange-600', earned: totalScans >= 10 },
  ].filter(b => b.earned);

  return (
    <div className="p-6 glass-card rounded-3xl md:p-8 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-bold text-white">My Profile</h2>
        {saved && (
          <span className="px-3 py-1 text-xs font-bold text-green-400 border rounded-full bg-green-500/10 border-green-500/30 animate-fade-in">
            ✓ Saved
          </span>
        )}
      </div>

      {/* Avatar + Name */}
      <div className="flex flex-col items-center mb-8">
        <div className="relative mb-4">
          <img
            src={avatarUrl}
            alt={profile.name}
            className="w-24 h-24 rounded-full ring-4 ring-cyan-500/40 shadow-2xl shadow-cyan-500/20"
          />
          <div className={`absolute -bottom-1 -right-1 px-2 py-0.5 text-[10px] font-black uppercase rounded-full border ${profile.role === 'admin' ? 'bg-amber-500/20 border-amber-500/50 text-amber-400' : 'bg-cyan-500/20 border-cyan-500/50 text-cyan-400'}`}>
            {profile.role === 'admin' ? <span className="flex items-center gap-1"><Shield className="w-3 h-3" />Admin</span> : 'User'}
          </div>
        </div>
        {!editing && (
          <>
            <h3 className="text-xl font-bold text-white">{profile.name}</h3>
            <p className="text-sm text-slate-400">{profile.email}</p>
          </>
        )}
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-3 mb-8">
        {[
          { label: 'Total Scans', value: totalScans, icon: Fish, color: 'text-cyan-400' },
          { label: 'Member Since', value: new Date(profile.joinedAt).getFullYear(), icon: Clock, color: 'text-blue-400' },
          { label: 'Badges', value: badges.length, icon: Award, color: 'text-amber-400' },
        ].map((stat, i) => (
          <div key={i} className="p-4 text-center border bg-slate-800/50 rounded-2xl border-white/5">
            <stat.icon className={`w-5 h-5 mx-auto mb-1 ${stat.color}`} />
            <p className="text-xl font-black text-white">{stat.value}</p>
            <p className="text-[10px] text-slate-500 font-medium">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Badges */}
      {badges.length > 0 && (
        <div className="mb-8">
          <p className="mb-3 text-xs font-bold tracking-widest uppercase text-slate-500">Achievements</p>
          <div className="flex flex-wrap gap-2">
            {badges.map((b, i) => (
              <span key={i} className={`px-3 py-1.5 text-xs font-bold text-white rounded-full bg-gradient-to-r ${b.color} shadow-lg`}>
                🏅 {b.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Profile Details / Edit Form */}
      {editing ? (
        <div className="space-y-4">
          {[
            { label: 'Full Name', key: 'name', icon: User, type: 'text', placeholder: 'Your name' },
            { label: 'Phone', key: 'phone', icon: Phone, type: 'tel', placeholder: '+91 00000 00000' },
            { label: 'Location', key: 'location', icon: MapPin, type: 'text', placeholder: 'City, State' },
          ].map(field => (
            <div key={field.key}>
              <label className="ml-1 text-xs font-bold tracking-widest uppercase text-slate-500">{field.label}</label>
              <div className="relative mt-1 group">
                <field.icon className="absolute w-4 h-4 -translate-y-1/2 left-4 top-1/2 text-slate-500" />
                <input
                  type={field.type}
                  value={(editForm as any)[field.key]}
                  onChange={e => setEditForm({ ...editForm, [field.key]: e.target.value })}
                  placeholder={field.placeholder}
                  className="w-full py-3 pl-11 pr-4 text-white border outline-none bg-slate-800/60 border-white/10 rounded-xl placeholder-slate-600 focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/10"
                />
              </div>
            </div>
          ))}
          <div>
            <label className="ml-1 text-xs font-bold tracking-widest uppercase text-slate-500">Bio</label>
            <div className="relative mt-1">
              <FileText className="absolute w-4 h-4 left-4 top-3.5 text-slate-500" />
              <textarea
                value={editForm.bio}
                onChange={e => setEditForm({ ...editForm, bio: e.target.value })}
                placeholder="Tell us about yourself..."
                rows={3}
                className="w-full py-3 pl-11 pr-4 text-white border outline-none bg-slate-800/60 border-white/10 rounded-xl placeholder-slate-600 focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/10 resize-none"
              />
            </div>
          </div>

          <div className="flex gap-3 mt-6">
            <button
              onClick={saveProfile}
              className="flex items-center justify-center flex-1 gap-2 py-3 font-bold text-white transition-all rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 active:scale-[0.98]"
            >
              <Save className="w-4 h-4" /> Save Changes
            </button>
            <button
              onClick={() => { setEditing(false); setEditForm({ ...profile }); }}
              className="flex items-center justify-center gap-2 px-5 py-3 font-bold transition-all border text-slate-300 rounded-xl bg-white/5 border-white/10 hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {[
            { icon: Mail, label: 'Email', value: profile.email },
            { icon: Phone, label: 'Phone', value: profile.phone || 'Not set' },
            { icon: MapPin, label: 'Location', value: profile.location || 'Not set' },
            { icon: FileText, label: 'Bio', value: profile.bio || 'No bio added yet' },
            { icon: Clock, label: 'Joined', value: joinDate },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-3 p-3 border rounded-xl bg-white/3 border-white/5">
              <item.icon className="w-4 h-4 mt-0.5 text-cyan-400 shrink-0" />
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{item.label}</p>
                <p className="text-sm font-medium text-slate-200">{item.value}</p>
              </div>
            </div>
          ))}

          <button
            onClick={() => setEditing(true)}
            className="flex items-center justify-center w-full gap-2 py-3 mt-2 font-bold text-white transition-all border rounded-xl bg-white/5 border-white/10 hover:bg-cyan-500/10 hover:border-cyan-500/30 hover:text-cyan-400"
          >
            <Edit3 className="w-4 h-4" /> Edit Profile
          </button>
        </div>
      )}

      {/* Danger Zone */}
      <div className="pt-6 mt-8 border-t border-white/5">
        <p className="mb-3 text-xs font-bold tracking-widest uppercase text-slate-500">Account Actions</p>
        <div className="space-y-2">
          {scanHistory.length > 0 && (
            <button
              onClick={onClearHistory}
              className="flex items-center justify-between w-full px-4 py-3 text-sm font-bold transition-all border text-slate-400 rounded-xl bg-white/3 border-white/5 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400"
            >
              <span className="flex items-center gap-2"><Trash2 className="w-4 h-4" /> Clear Scan History</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={onLogout}
            className="flex items-center justify-between w-full px-4 py-3 text-sm font-bold transition-all border rounded-xl bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20"
          >
            <span className="flex items-center gap-2"><LogOut className="w-4 h-4" /> Logout</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
