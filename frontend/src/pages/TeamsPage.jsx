import React, { useState, useEffect } from 'react';
import { Users, Plus, UserPlus, Trash2 } from 'lucide-react';
import teamService from '../services/teamService';
import Modal from '../components/common/Modal';

export default function TeamsPage() {
  const [teams, setTeams] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', description: '' });

  useEffect(() => { loadTeams(); }, []);

  async function loadTeams() {
    setLoading(true);
    try { const res = await teamService.list(); setTeams(res?.data || res || []); } catch (e) { console.error(e); }
    setLoading(false);
  }

  async function createTeam() {
    try { await teamService.create(form); setShowCreate(false); setForm({ name: '', description: '' }); loadTeams(); } catch (e) { console.error(e); }
  }

  async function viewMembers(teamId) {
    setSelectedTeam(teamId);
    try { const res = await teamService.getMembers(teamId); setMembers(res?.data || res || []); } catch (e) { console.error(e); }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-bold text-slate-900">Teams</h1><p className="text-sm text-slate-500 mt-1">Manage teams and collaboration</p></div>
        <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"><Plus className="w-4 h-4" />New Team</button>
      </div>
      {loading ? <div className="text-center py-12 text-slate-400">Loading...</div> : teams.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center"><Users className="w-12 h-12 text-slate-300 mx-auto mb-3" /><p className="text-sm text-slate-500">No teams yet. Create your first team to start collaborating.</p></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {teams.map(team => (
            <div key={team.id} className="bg-white rounded-xl border border-slate-200 p-6 hover:shadow-md transition-shadow cursor-pointer" onClick={() => viewMembers(team.id)}>
              <h3 className="font-semibold text-slate-900">{team.name}</h3>
              <p className="text-sm text-slate-500 mt-1">{team.description || 'No description'}</p>
              <div className="flex items-center gap-2 mt-4 text-xs text-slate-400"><Users className="w-3.5 h-3.5" />Click to manage members</div>
            </div>
          ))}
        </div>
      )}
      {selectedTeam && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200">
          <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center"><h3 className="font-semibold text-slate-900">Team Members</h3><button onClick={() => setSelectedTeam(null)} className="text-sm text-slate-500 hover:text-slate-700">Close</button></div>
          <div className="divide-y divide-slate-100">
            {members.map(m => (
              <div key={m.id} className="px-6 py-4 flex items-center justify-between">
                <div><p className="text-sm font-medium text-slate-900">{m.name || m.user_id}</p><p className="text-xs text-slate-500">{m.email || ''}</p></div>
                <span className={`px-2 py-1 text-xs font-semibold rounded-full ${m.role === 'admin' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-600'}`}>{m.role}</span>
              </div>
            ))}
            {members.length === 0 && <div className="px-6 py-8 text-center text-slate-400 text-sm">No members</div>}
          </div>
        </div>
      )}
      {showCreate && (
        <Modal isOpen={showCreate} title="Create Team" onClose={() => setShowCreate(false)}>
          <div className="space-y-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Name</label><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Description</label><textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500" /></div>
            <div className="flex gap-3 justify-end"><button onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50">Cancel</button><button onClick={createTeam} className="px-4 py-2 text-sm text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">Create</button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
