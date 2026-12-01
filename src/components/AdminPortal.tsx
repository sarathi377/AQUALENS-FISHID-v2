import { useState, useEffect } from 'react';
import {
  Shield, Users, Fish, Book, Phone, Trash2, Plus, Search,
  Edit3, Save, X, CheckCircle, AlertTriangle, BarChart3,
  UserPlus, Crown, User as UserIcon, RefreshCw, Database, Upload
} from 'lucide-react';
import { FishData, HistoryItem, Department, User } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AdminPortalProps {
  currentUser: User | null;
  scanHistory: HistoryItem[];
  onDeleteScan: (id: string) => void;
  onClearAllScans: () => void;
  fishList: FishData[];
  onUpdateFishList: (list: FishData[]) => void;
  departments: Department[];
  onUpdateDepartments: (depts: Department[]) => void;
}

type AdminSection = 'overview' | 'users' | 'scans' | 'species' | 'emergency';

export default function AdminPortal({
  currentUser,
  scanHistory,
  onDeleteScan,
  onClearAllScans,
  fishList,
  onUpdateFishList,
  departments,
  onUpdateDepartments,
}: AdminPortalProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'user' as 'user' | 'admin',
    location: '',
    phone: '',
  });
  const [editingUserEmail, setEditingUserEmail] = useState<string | null>(null);
  const [editUserForm, setEditUserForm] = useState<any>(null);

  // Species form state
  const [showAddSpecies, setShowAddSpecies] = useState(false);
  const [newSpecies, setNewSpecies] = useState({
    name: '',
    scientificName: '',
    category: 'Saltwater' as 'Freshwater' | 'Saltwater' | 'Brackish',
    description: '',
    habitat: '',
    vitamins: '',
    idealConditions: '',
    isPoisonous: false,
    image: '',
  });
  const [editingSpeciesId, setEditingSpeciesId] = useState<number | null>(null);
  const [editSpeciesForm, setEditSpeciesForm] = useState({
    name: '',
    scientificName: '',
    category: 'Saltwater' as 'Freshwater' | 'Saltwater' | 'Brackish',
    description: '',
    habitat: '',
    vitamins: '',
    idealConditions: '',
    isPoisonous: false,
    image: '',
  });

  // Department form state
  const [showAddDept, setShowAddDept] = useState(false);
  const [newDept, setNewDept] = useState<Department>({
    name: '',
    telephone: '',
    fax: '-',
    email: '',
  });

  const [toast, setToast] = useState<string | null>(null);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userLoadWarning, setUserLoadWarning] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const loadUsers = async () => {
    const localUsers: any[] = JSON.parse(localStorage.getItem('aqualens_users') || '[]');
    if (!isSupabaseConfigured || !supabase) {
      setUsers(localUsers);
      return;
    }

    setLoadingUsers(true);
    setUserLoadWarning(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, email, role, phone, location, bio, total_scans, joined_at')
        .order('joined_at', { ascending: false });

      if (error) {
        setUserLoadWarning(`Could not load Supabase profiles: ${error.message}`);
        setUsers(localUsers);
        return;
      }

      if (!sessionData.session && (!data || data.length === 0)) {
        setUserLoadWarning('Signed in with local admin. Sign in with a Supabase admin account to view all cloud users.');
      }

      const remoteUsers = (data || []).map((row: any) => ({
        id: row.id,
        name: row.name || row.email?.split('@')[0] || 'User',
        email: row.email,
        role: row.role || 'user',
        phone: row.phone || '',
        location: row.location || '',
        bio: row.bio || '',
        totalScans: row.total_scans || 0,
        joinedAt: row.joined_at,
        source: 'supabase',
      }));

      // Merge remote Supabase users with any local-only accounts (e.g. seeded admin)
      const remoteEmails = new Set(remoteUsers.map((u: any) => (u.email || '').toLowerCase()));
      const merged = [
        ...remoteUsers,
        ...localUsers.filter((u: any) => !remoteEmails.has((u.email || '').toLowerCase())),
      ];
      setUsers(merged);
    } catch {
      setUsers(localUsers);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const saveUsers = (updated: any[]) => {
    localStorage.setItem('aqualens_users', JSON.stringify(updated));
    setUsers(updated);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserForm.name || !newUserForm.email || !newUserForm.password) return;
    if (users.some(u => u.email === newUserForm.email)) {
      notify('Email already exists');
      return;
    }
    const created = {
      id: 'USER-' + Date.now().toString(36).toUpperCase(),
      ...newUserForm,
      joinedAt: new Date().toISOString(),
      bio: '',
      totalScans: 0,
    };
    saveUsers([...users, created]);
    setNewUserForm({ name: '', email: '', password: '', role: 'user', location: '', phone: '' });
    setShowAddUser(false);
    notify('User created');
  };

  const handleToggleRole = async (email: string) => {
    if (email === currentUser?.email) {
      notify('Cannot change your own role');
      return;
    }
    const target = users.find(u => u.email === email);
    const nextRole = target?.role === 'admin' ? 'user' : 'admin';

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('profiles')
        .update({ role: nextRole, updated_at: new Date().toISOString() })
        .eq('email', email);
      if (error) {
        notify(`Failed to update role: ${error.message}`);
        return;
      }
    }

    const updated = users.map(u =>
      u.email === email ? { ...u, role: nextRole } : u
    );
    saveUsers(updated);
    notify('User role updated');
  };

  const handleDeleteUser = async (email: string) => {
    if (email === currentUser?.email) {
      notify('Cannot delete your own account');
      return;
    }
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('email', email);
      if (error) {
        notify(`Failed to delete user: ${error.message}`);
        return;
      }
    }
    saveUsers(users.filter(u => u.email !== email));
    notify('User deleted');
  };

  const handleSaveUserEdit = async () => {
    if (!editUserForm) return;
    if (isSupabaseConfigured && supabase && editingUserEmail) {
      const { error } = await supabase
        .from('profiles')
        .update({
          name: editUserForm.name,
          phone: editUserForm.phone || '',
          location: editUserForm.location || '',
          updated_at: new Date().toISOString(),
        })
        .eq('email', editingUserEmail);
      if (error) {
        notify(`Failed to update user: ${error.message}`);
        return;
      }
    }
    const updated = users.map(u => (u.email === editingUserEmail ? { ...u, ...editUserForm } : u));
    saveUsers(updated);
    setEditingUserEmail(null);
    setEditUserForm(null);
    notify('User updated');
  };

  const handleAddSpecies = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSpecies.name || !newSpecies.scientificName) return;
    const item: FishData = {
      id: Date.now(),
      name: {
        en: newSpecies.name, hi: newSpecies.name, mr: newSpecies.name,
        ta: newSpecies.name, te: newSpecies.name, bn: newSpecies.name, ml: newSpecies.name,
      },
      scientificName: newSpecies.scientificName,
      description: {
        en: newSpecies.description || 'Marine fish species.',
        hi: newSpecies.description || 'Marine fish species.',
        mr: newSpecies.description || 'Marine fish species.',
        ta: newSpecies.description || 'Marine fish species.',
        te: newSpecies.description || 'Marine fish species.',
        bn: newSpecies.description || 'Marine fish species.',
        ml: newSpecies.description || 'Marine fish species.',
      },
      habitat: {
        en: newSpecies.habitat || 'Coastal waters.',
        hi: newSpecies.habitat || 'Coastal waters.',
        mr: newSpecies.habitat || 'Coastal waters.',
        ta: newSpecies.habitat || 'Coastal waters.',
        te: newSpecies.habitat || 'Coastal waters.',
        bn: newSpecies.habitat || 'Coastal waters.',
        ml: newSpecies.habitat || 'Coastal waters.',
      },
      color: '#38bdf8',
      category: newSpecies.category,
      vitamins: {
        en: newSpecies.vitamins || 'Omega-3, Protein',
        hi: newSpecies.vitamins || 'Omega-3, Protein',
        mr: newSpecies.vitamins || 'Omega-3, Protein',
        ta: newSpecies.vitamins || 'Omega-3, Protein',
        te: newSpecies.vitamins || 'Omega-3, Protein',
        bn: newSpecies.vitamins || 'Omega-3, Protein',
        ml: newSpecies.vitamins || 'Omega-3, Protein',
      },
      idealConditions: {
        en: newSpecies.idealConditions || '20-30°C',
        hi: newSpecies.idealConditions || '20-30°C',
        mr: newSpecies.idealConditions || '20-30°C',
        ta: newSpecies.idealConditions || '20-30°C',
        te: newSpecies.idealConditions || '20-30°C',
        bn: newSpecies.idealConditions || '20-30°C',
        ml: newSpecies.idealConditions || '20-30°C',
      },
      isPoisonous: newSpecies.isPoisonous,
      image: newSpecies.image || 'https://images.unsplash.com/photo-1524704654690-b56c05c78a00?w=400',
    };
    onUpdateFishList([item, ...fishList]);
    setNewSpecies({
      name: '', scientificName: '', category: 'Saltwater', description: '',
      habitat: '', vitamins: '', idealConditions: '', isPoisonous: false, image: '',
    });
    setShowAddSpecies(false);
    notify('Species added to Wiki');
  };

  const handleDeleteSpecies = (id: number) => {
    onUpdateFishList(fishList.filter(f => f.id !== id));
    if (editingSpeciesId === id) setEditingSpeciesId(null);
    notify('Species removed');
  };

  const handleSpeciesImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'add' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result;
      if (typeof dataUrl === 'string') {
        if (target === 'add') {
          setNewSpecies(prev => ({ ...prev, image: dataUrl }));
        } else {
          setEditSpeciesForm(prev => ({ ...prev, image: dataUrl }));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const startEditSpecies = (fish: FishData) => {
    setEditingSpeciesId(fish.id);
    setEditSpeciesForm({
      name: fish.name.en,
      scientificName: fish.scientificName,
      category: fish.category,
      description: fish.description.en,
      habitat: fish.habitat.en,
      vitamins: fish.vitamins.en,
      idealConditions: fish.idealConditions.en,
      isPoisonous: fish.isPoisonous,
      image: fish.image,
    });
  };

  const handleSaveSpeciesEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingSpeciesId === null || !editSpeciesForm.name || !editSpeciesForm.scientificName) return;
    const updated = fishList.map(fish => {
      if (fish.id !== editingSpeciesId) return fish;
      return {
        ...fish,
        name: { ...fish.name, en: editSpeciesForm.name },
        scientificName: editSpeciesForm.scientificName,
        category: editSpeciesForm.category,
        description: { ...fish.description, en: editSpeciesForm.description },
        habitat: { ...fish.habitat, en: editSpeciesForm.habitat },
        vitamins: { ...fish.vitamins, en: editSpeciesForm.vitamins },
        idealConditions: { ...fish.idealConditions, en: editSpeciesForm.idealConditions },
        isPoisonous: editSpeciesForm.isPoisonous,
        image: editSpeciesForm.image || fish.image,
      };
    });
    onUpdateFishList(updated);
    setEditingSpeciesId(null);
    notify('Species updated');
  };

  const handleAddDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDept.name || !newDept.telephone) return;
    onUpdateDepartments([...departments, newDept]);
    setNewDept({ name: '', telephone: '', fax: '-', email: '' });
    setShowAddDept(false);
    notify('Emergency contact added');
  };

  const handleDeleteDepartment = (idx: number) => {
    onUpdateDepartments(departments.filter((_, i) => i !== idx));
    notify('Contact removed');
  };

  const filteredUsers = users.filter(u =>
    (u.name || '').toLowerCase().includes(userSearch.toLowerCase()) ||
    (u.email || '').toLowerCase().includes(userSearch.toLowerCase())
  );

  const adminCount = users.filter(u => u.role === 'admin').length;

  return (
    <div className="p-6 glass-card rounded-3xl md:p-8 animate-fade-in">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed z-[110] flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-emerald-300 border rounded-xl top-6 right-6 bg-slate-900/95 border-emerald-500/40 shadow-2xl backdrop-blur-xl animate-fade-in">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="p-3 shadow-lg rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-600 shadow-amber-500/20">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-white">Admin Portal</h2>
            <p className="text-xs text-slate-400">Manage users, scans, species wiki & emergency contacts</p>
          </div>
        </div>
        <span className="px-3 py-1 text-[10px] font-black tracking-widest uppercase border rounded-full bg-amber-500/10 border-amber-500/30 text-amber-400">
          Super Admin
        </span>
      </div>

      {/* Section Tabs */}
      <div className="flex gap-2 pb-2 mb-6 overflow-x-auto scrollbar-hide">
        {[
          { id: 'overview', label: 'Overview', icon: BarChart3 },
          { id: 'users', label: `Users (${users.length})`, icon: Users },
          { id: 'scans', label: `Scans (${scanHistory.length})`, icon: Fish },
          { id: 'species', label: `Wiki (${fishList.length})`, icon: Book },
          { id: 'emergency', label: 'SOS Contacts', icon: Phone },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setSection(tab.id as AdminSection)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              section === tab.id
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-lg shadow-amber-500/20'
                : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white border border-white/5'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW SECTION */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: 'Total Users', value: users.length, sub: `${adminCount} admin(s)`, icon: Users, color: 'text-cyan-400', bg: 'from-cyan-500/20 to-blue-500/10' },
              { label: 'Total Scans', value: scanHistory.length, sub: 'Saved in device', icon: Fish, color: 'text-emerald-400', bg: 'from-emerald-500/20 to-teal-500/10' },
              { label: 'Wiki Species', value: fishList.length, sub: `${fishList.filter(f => f.isPoisonous).length} toxic`, icon: Book, color: 'text-purple-400', bg: 'from-purple-500/20 to-pink-500/10' },
              { label: 'SOS Contacts', value: departments.length, sub: 'Active lines', icon: Phone, color: 'text-red-400', bg: 'from-red-500/20 to-orange-500/10' },
            ].map((stat, i) => (
              <div key={i} className={`p-4 border rounded-2xl bg-gradient-to-br ${stat.bg} border-white/10`}>
                <stat.icon className={`w-5 h-5 mb-2 ${stat.color}`} />
                <p className="text-2xl font-black text-white">{stat.value}</p>
                <p className="text-xs font-bold text-slate-300">{stat.label}</p>
                <p className="text-[10px] text-slate-400 mt-0.5">{stat.sub}</p>
              </div>
            ))}
          </div>

          {/* Quick Actions */}
          <div className="p-5 border rounded-2xl bg-slate-900/60 border-white/5">
            <h3 className="mb-4 text-xs font-bold tracking-widest uppercase text-slate-400">Quick Actions</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                onClick={() => { setSection('users'); setShowAddUser(true); }}
                className="flex items-center justify-center gap-2 p-3 text-xs font-bold text-cyan-300 transition-all border rounded-xl bg-cyan-500/10 border-cyan-500/20 hover:bg-cyan-500/20"
              >
                <UserPlus className="w-4 h-4" /> Add New User
              </button>
              <button
                onClick={() => { setSection('species'); setShowAddSpecies(true); }}
                className="flex items-center justify-center gap-2 p-3 text-xs font-bold text-purple-300 transition-all border rounded-xl bg-purple-500/10 border-purple-500/20 hover:bg-purple-500/20"
              >
                <Plus className="w-4 h-4" /> Add Wiki Species
              </button>
              <button
                onClick={() => { loadUsers(); notify('Data refreshed'); }}
                className="flex items-center justify-center gap-2 p-3 text-xs font-bold transition-all border text-slate-300 rounded-xl bg-white/5 border-white/10 hover:bg-white/10"
              >
                <RefreshCw className="w-4 h-4" /> Refresh Data
              </button>
            </div>
          </div>

          {/* Recent Users Preview */}
          <div className="p-5 border rounded-2xl bg-slate-900/60 border-white/5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold tracking-widest uppercase text-slate-400">Registered Accounts</h3>
              <button onClick={() => setSection('users')} className="text-xs font-bold text-amber-400 hover:underline">
                Manage All →
              </button>
            </div>
            <div className="space-y-2">
              {users.slice(0, 4).map((u, i) => (
                <div key={i} className="flex items-center justify-between p-3 border rounded-xl bg-white/3 border-white/5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 rounded-xl ${u.role === 'admin' ? 'bg-amber-500/20 text-amber-400' : 'bg-cyan-500/20 text-cyan-400'}`}>
                      {u.role === 'admin' ? <Crown className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{u.name}</p>
                      <p className="text-xs truncate text-slate-400">{u.email}</p>
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 text-[10px] font-bold uppercase rounded-full ${u.role === 'admin' ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-700/60 text-slate-300'}`}>
                    {u.role || 'user'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* USERS SECTION */}
      {section === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute w-4 h-4 -translate-y-1/2 left-4 top-1/2 text-slate-500" />
              <input
                type="text"
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                placeholder="Search users by name or email..."
                className="w-full py-3 pl-11 pr-4 text-sm text-white border outline-none bg-slate-900/60 border-white/10 rounded-xl placeholder-slate-500 focus:border-amber-500/50"
              />
            </div>
            <button
              onClick={() => setShowAddUser(!showAddUser)}
              className="flex items-center justify-center gap-2 px-5 py-3 text-xs font-bold text-white transition-all rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500"
            >
              <UserPlus className="w-4 h-4" /> Add User
            </button>
          </div>

          {showAddUser && (
            <form onSubmit={handleCreateUser} className="p-5 space-y-3 border rounded-2xl bg-slate-900/80 border-amber-500/30">
              <div className="flex items-center justify-between mb-1">
                <h4 className="text-sm font-bold text-amber-400">Create New User</h4>
                <button type="button" onClick={() => setShowAddUser(false)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input required placeholder="Full Name" value={newUserForm.name} onChange={e => setNewUserForm({ ...newUserForm, name: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input required type="email" placeholder="Email" value={newUserForm.email} onChange={e => setNewUserForm({ ...newUserForm, email: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input required type="password" placeholder="Password" value={newUserForm.password} onChange={e => setNewUserForm({ ...newUserForm, password: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <select value={newUserForm.role} onChange={e => setNewUserForm({ ...newUserForm, role: e.target.value as 'user' | 'admin' })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl">
                  <option value="user">Role: User</option>
                  <option value="admin">Role: Admin</option>
                </select>
              </div>
              <button type="submit" className="w-full py-2.5 text-xs font-bold text-white rounded-xl bg-amber-500 hover:bg-amber-400">
                Create Account
              </button>
            </form>
          )}

          {userLoadWarning && (
            <div className="flex items-start gap-2.5 p-3.5 text-xs border rounded-xl bg-amber-500/10 border-amber-500/30 text-amber-300">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-400" />
              <span>{userLoadWarning}</span>
            </div>
          )}

          {loadingUsers && (
            <p className="text-xs text-slate-400">Loading users from Supabase...</p>
          )}

          <div className="space-y-3">
            {filteredUsers.map((u, idx) => (
              <div key={u.email || idx} className="p-4 border rounded-2xl bg-slate-900/60 border-white/5">
                {editingUserEmail === u.email ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input value={editUserForm.name} onChange={e => setEditUserForm({ ...editUserForm, name: e.target.value })} placeholder="Name" className="px-3 py-2 text-sm text-white border rounded-xl bg-slate-950/60 border-white/10" />
                      <input value={editUserForm.phone || ''} onChange={e => setEditUserForm({ ...editUserForm, phone: e.target.value })} placeholder="Phone" className="px-3 py-2 text-sm text-white border rounded-xl bg-slate-950/60 border-white/10" />
                      <input value={editUserForm.location || ''} onChange={e => setEditUserForm({ ...editUserForm, location: e.target.value })} placeholder="Location" className="px-3 py-2 text-sm text-white border rounded-xl bg-slate-950/60 border-white/10" />
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleSaveUserEdit} className="flex items-center gap-1 px-4 py-2 text-xs font-bold text-white bg-emerald-600 rounded-xl hover:bg-emerald-500">
                        <Save className="w-3.5 h-3.5" /> Save
                      </button>
                      <button onClick={() => setEditingUserEmail(null)} className="px-4 py-2 text-xs font-bold rounded-xl bg-white/5 text-slate-300">Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={`https://ui-avatars.com/api/?name=${encodeURIComponent(u.name || 'U')}&background=${u.role === 'admin' ? 'f59e0b' : '0ea5e9'}&color=fff`}
                        alt={u.name}
                        className="w-10 h-10 rounded-full shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-white truncate">{u.name}</p>
                          <span className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-full ${u.role === 'admin' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-cyan-500/15 text-cyan-300'}`}>
                            {u.role || 'user'}
                          </span>
                        </div>
                        <p className="text-xs truncate text-slate-400">{u.email}</p>
                        {(u.location || u.phone) && (
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            {[u.location, u.phone].filter(Boolean).join(' • ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => { setEditingUserEmail(u.email); setEditUserForm({ ...u }); }}
                        className="p-2 transition-colors rounded-xl bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
                        title="Edit User"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleToggleRole(u.email)}
                        className="p-2 transition-colors rounded-xl bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                        title="Toggle Admin Role"
                      >
                        <Crown className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteUser(u.email)}
                        className="p-2 text-red-400 transition-colors rounded-xl bg-red-500/10 hover:bg-red-500/20"
                        title="Delete User"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SCANS SECTION */}
      {section === 'scans' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold tracking-wider uppercase text-slate-400">
              All Recorded Scans ({scanHistory.length})
            </p>
            {scanHistory.length > 0 && (
              <button
                onClick={() => { onClearAllScans(); notify('All scans cleared'); }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-400 border rounded-xl bg-red-500/10 border-red-500/20 hover:bg-red-500/20"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear All
              </button>
            )}
          </div>

          {scanHistory.length === 0 ? (
            <div className="py-12 text-center border rounded-2xl bg-slate-900/40 border-white/5 text-slate-500">
              <Database className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No scan records found.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {scanHistory.map(item => (
                <div key={item.id} className="flex items-center justify-between gap-4 p-3 border rounded-2xl bg-slate-900/60 border-white/5">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={item.image} alt={item.result.commonName} className="object-cover w-14 h-14 rounded-xl shrink-0 bg-slate-800" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.result.commonName || 'Unknown'}</p>
                      <p className="text-xs italic truncate text-cyan-400">{item.result.scientificName}</p>
                      <div className="flex flex-wrap gap-2 mt-1 text-[10px] text-slate-400">
                        {item.result.confidence && <span>Confidence: {item.result.confidence}%</span>}
                        {item.result.freshness?.grade && <span>• Freshness: {item.result.freshness.grade}</span>}
                        <span>• {new Date(item.timestamp).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => { onDeleteScan(item.id); notify('Scan deleted'); }}
                    className="p-2 text-red-400 transition-colors rounded-xl bg-red-500/10 hover:bg-red-500/20 shrink-0"
                    title="Delete Scan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SPECIES WIKI SECTION */}
      {section === 'species' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold tracking-wider uppercase text-slate-400">
              Encyclopedia Species ({fishList.length})
            </p>
            <button
              onClick={() => setShowAddSpecies(!showAddSpecies)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600"
            >
              <Plus className="w-4 h-4" /> Add Species
            </button>
          </div>

          {showAddSpecies && (
            <form onSubmit={handleAddSpecies} className="p-5 space-y-3 border rounded-2xl bg-slate-900/80 border-cyan-500/30">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-cyan-400">Add New Fish Species</h4>
                <button type="button" onClick={() => setShowAddSpecies(false)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input required placeholder="Common Name (e.g. Tuna)" value={newSpecies.name} onChange={e => setNewSpecies({ ...newSpecies, name: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input required placeholder="Scientific Name" value={newSpecies.scientificName} onChange={e => setNewSpecies({ ...newSpecies, scientificName: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <select value={newSpecies.category} onChange={e => setNewSpecies({ ...newSpecies, category: e.target.value as any })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl">
                  <option value="Saltwater">Saltwater</option>
                  <option value="Freshwater">Freshwater</option>
                  <option value="Brackish">Brackish</option>
                </select>
                <input placeholder="Ideal Conditions (e.g. 20-30°C)" value={newSpecies.idealConditions} onChange={e => setNewSpecies({ ...newSpecies, idealConditions: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input placeholder="Habitat" value={newSpecies.habitat} onChange={e => setNewSpecies({ ...newSpecies, habitat: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input placeholder="Vitamins & Nutrition" value={newSpecies.vitamins} onChange={e => setNewSpecies({ ...newSpecies, vitamins: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
              </div>

              {/* Image URL or Upload */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  placeholder="Paste Image URL or upload a file →"
                  value={newSpecies.image}
                  onChange={e => setNewSpecies({ ...newSpecies, image: e.target.value })}
                  className="flex-1 px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl"
                />
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-cyan-300 border cursor-pointer rounded-xl bg-cyan-500/10 border-cyan-500/30 hover:bg-cyan-500/20 shrink-0">
                  <Upload className="w-4 h-4" />
                  Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => handleSpeciesImageUpload(e, 'add')}
                  />
                </label>
                {newSpecies.image && (
                  <img src={newSpecies.image} alt="Preview" className="object-cover w-10 h-10 border rounded-xl border-white/10 shrink-0" />
                )}
              </div>

              <textarea placeholder="Description" rows={2} value={newSpecies.description} onChange={e => setNewSpecies({ ...newSpecies, description: e.target.value })} className="w-full px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl resize-none" />
              <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <input type="checkbox" checked={newSpecies.isPoisonous} onChange={e => setNewSpecies({ ...newSpecies, isPoisonous: e.target.checked })} className="rounded" />
                Mark as Toxic / Poisonous Species
              </label>
              <button type="submit" className="w-full py-2.5 text-xs font-bold text-white rounded-xl bg-cyan-500 hover:bg-cyan-400">
                Save Species
              </button>
            </form>
          )}

          <div className="space-y-3">
            {fishList.map(fish => (
              <div key={fish.id} className="p-3 border rounded-2xl bg-slate-900/60 border-white/5">
                {editingSpeciesId === fish.id ? (
                  <form onSubmit={handleSaveSpeciesEdit} className="p-2 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold tracking-wider uppercase text-cyan-400">Edit Species</h4>
                      <button type="button" onClick={() => setEditingSpeciesId(null)} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input required placeholder="Common Name" value={editSpeciesForm.name} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, name: e.target.value })} className="px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                      <input required placeholder="Scientific Name" value={editSpeciesForm.scientificName} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, scientificName: e.target.value })} className="px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                      <select value={editSpeciesForm.category} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, category: e.target.value as any })} className="px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl">
                        <option value="Saltwater">Saltwater</option>
                        <option value="Freshwater">Freshwater</option>
                        <option value="Brackish">Brackish</option>
                      </select>
                      <input placeholder="Ideal Conditions" value={editSpeciesForm.idealConditions} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, idealConditions: e.target.value })} className="px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                      <input placeholder="Habitat" value={editSpeciesForm.habitat} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, habitat: e.target.value })} className="px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                      <input placeholder="Vitamins & Nutrition" value={editSpeciesForm.vitamins} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, vitamins: e.target.value })} className="px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                    </div>

                    {/* Image URL or Upload */}
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        placeholder="Image URL or upload file →"
                        value={editSpeciesForm.image}
                        onChange={e => setEditSpeciesForm({ ...editSpeciesForm, image: e.target.value })}
                        className="flex-1 px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl"
                      />
                      <label className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-cyan-300 border cursor-pointer rounded-xl bg-cyan-500/10 border-cyan-500/30 hover:bg-cyan-500/20 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        Upload Image
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={e => handleSpeciesImageUpload(e, 'edit')}
                        />
                      </label>
                      {editSpeciesForm.image && (
                        <img src={editSpeciesForm.image} alt="Preview" className="object-cover w-10 h-10 border rounded-xl border-white/10 shrink-0" />
                      )}
                    </div>

                    <textarea placeholder="Description" rows={2} value={editSpeciesForm.description} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, description: e.target.value })} className="w-full px-3 py-2 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl resize-none" />
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
                      <input type="checkbox" checked={editSpeciesForm.isPoisonous} onChange={e => setEditSpeciesForm({ ...editSpeciesForm, isPoisonous: e.target.checked })} className="rounded" />
                      Mark as Toxic / Poisonous Species
                    </label>
                    <div className="flex gap-2">
                      <button type="submit" className="flex items-center justify-center flex-1 gap-1.5 py-2 text-xs font-bold text-white rounded-xl bg-emerald-600 hover:bg-emerald-500">
                        <Save className="w-3.5 h-3.5" /> Save Changes
                      </button>
                      <button type="button" onClick={() => setEditingSpeciesId(null)} className="px-4 py-2 text-xs font-bold rounded-xl bg-white/5 text-slate-300 hover:bg-white/10">
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={fish.image} alt={fish.name.en} className="object-cover w-12 h-12 rounded-xl shrink-0 bg-slate-800" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-white truncate">{fish.name.en}</p>
                          {fish.isPoisonous && (
                            <span className="flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-bold text-red-400 bg-red-500/15 rounded-full">
                              <AlertTriangle className="w-3 h-3" /> Toxic
                            </span>
                          )}
                        </div>
                        <p className="text-xs italic truncate text-slate-400">{fish.scientificName} • {fish.category}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => startEditSpecies(fish)}
                        className="p-2 transition-colors rounded-xl bg-white/5 text-slate-300 hover:bg-cyan-500/20 hover:text-cyan-400"
                        title="Edit Species"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteSpecies(fish.id)}
                        className="p-2 text-red-400 transition-colors rounded-xl bg-red-500/10 hover:bg-red-500/20"
                        title="Delete Species"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EMERGENCY CONTACTS SECTION */}
      {section === 'emergency' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold tracking-wider uppercase text-slate-400">
              Coast Guard / Emergency Contacts ({departments.length})
            </p>
            <button
              onClick={() => setShowAddDept(!showAddDept)}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white rounded-xl bg-gradient-to-r from-red-500 to-orange-600"
            >
              <Plus className="w-4 h-4" /> Add Contact
            </button>
          </div>

          {showAddDept && (
            <form onSubmit={handleAddDepartment} className="p-5 space-y-3 border rounded-2xl bg-slate-900/80 border-red-500/30">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-red-400">Add Emergency Contact</h4>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDept(false);
                    setNewDept({ name: '', telephone: '', fax: '-', email: '' });
                  }}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input required placeholder="Department Name" value={newDept.name} onChange={e => setNewDept({ ...newDept, name: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input required placeholder="Telephone" value={newDept.telephone} onChange={e => setNewDept({ ...newDept, telephone: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input placeholder="Email" value={newDept.email} onChange={e => setNewDept({ ...newDept, email: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
                <input placeholder="Fax" value={newDept.fax} onChange={e => setNewDept({ ...newDept, fax: e.target.value })} className="px-4 py-2.5 text-sm text-white border outline-none bg-slate-950/60 border-white/10 rounded-xl" />
              </div>
              <button type="submit" className="w-full py-2.5 text-xs font-bold text-white rounded-xl bg-red-500 hover:bg-red-400">
                Add Emergency Contact
              </button>
            </form>
          )}

          <div className="space-y-3">
            {departments.map((dept, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4 p-4 border rounded-2xl bg-slate-900/60 border-white/5">
                <div>
                  <p className="text-sm font-bold text-white">{dept.name}</p>
                  <p className="text-xs text-cyan-400">{dept.telephone}</p>
                  <p className="text-[10px] text-slate-400">{dept.email}</p>
                </div>
                <button
                  onClick={() => handleDeleteDepartment(idx)}
                  className="p-2 text-red-400 transition-colors rounded-xl bg-red-500/10 hover:bg-red-500/20"
                  title="Delete Contact"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
