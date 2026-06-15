import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Plus,
  DollarSign,
  TrendingUp,
  CheckCircle2,
  RotateCcw,
  Wallet,
  BarChart3,
} from 'lucide-react';
import Card from '../common/Card';
import StatusBadge from '../common/StatusBadge';
import DataTable from '../common/DataTable';
import Modal from '../common/Modal';
import { paymentService } from '../../services/paymentService';

export default function PaymentDashboard() {
  const [payments, setPayments] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({ amount: '', currency: 'USD', method: 'mock_card', description: '' });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [payRes, statsRes] = await Promise.allSettled([paymentService.getPayments(), paymentService.getPaymentStats()]);
      if (payRes.status === 'fulfilled') {
        const data = payRes.value?.data || payRes.value || [];
        setPayments(Array.isArray(data) ? data : data.payments || []);
      }
      if (statsRes.status === 'fulfilled') setStats(statsRes.value?.data || statsRes.value || {});
    } catch (err) { console.error('Failed to load payments:', err); }
    finally { setLoading(false); }
  }

  const handleCreate = async () => {
    try {
      await paymentService.createPayment({ ...createForm, amount: parseFloat(createForm.amount) });
      setShowCreateModal(false);
      setCreateForm({ amount: '', currency: 'USD', method: 'mock_card', description: '' });
      loadData();
    } catch (err) { console.error('Failed to create payment:', err); }
  };

  const handleProcess = async (id) => {
    try { await paymentService.processPayment(id); loadData(); }
    catch (err) { console.error('Failed to process:', err); }
  };

  const handleRefund = async (id) => {
    if (!window.confirm('Refund this payment?')) return;
    try { await paymentService.refundPayment(id); loadData(); }
    catch (err) { console.error('Failed to refund:', err); }
  };

  const columns = [
    { header: 'ID', accessor: 'id', render: (row) => <span className="font-mono text-xs text-slate-500">{row.id?.substring(0, 8)}...</span> },
    { header: 'Description', accessor: 'description', render: (row) => <span className="font-medium text-slate-900">{row.description || '-'}</span> },
    { header: 'Amount', accessor: 'amount', sortable: true, render: (row) => <span className="font-semibold text-slate-900">${(Number(row.amount) || 0).toFixed(2)}</span> },
    { header: 'Method', accessor: 'method', render: (row) => <span className="px-2 py-1 text-xs font-medium bg-slate-100 text-slate-600 rounded-md capitalize">{(row.method || 'mock_card').replace('mock_', '')}</span> },
    { header: 'Status', accessor: 'status', sortable: true, render: (row) => <StatusBadge status={row.status} size="sm" /> },
    { header: 'Date', accessor: 'created_at', sortable: true, render: (row) => row.created_at ? new Date(row.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-' },
    {
      header: '', accessor: 'actions',
      render: (row) => (
        <div className="flex items-center gap-1">
          {(row.status === 'pending' || row.status === 'draft') && (
            <button onClick={(e) => { e.stopPropagation(); handleProcess(row.id); }} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-success-600 bg-success-50 rounded-md hover:bg-success-100 transition-colors">
              <CheckCircle2 className="w-3 h-3" /> Process
            </button>
          )}
          {(row.status === 'paid' || row.status === 'completed') && (
            <button onClick={(e) => { e.stopPropagation(); handleRefund(row.id); }} className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-warning-600 bg-warning-50 rounded-md hover:bg-warning-100 transition-colors">
              <RotateCcw className="w-3 h-3" /> Refund
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="text-sm text-slate-500 mt-1">Manage mock payments and billing</p>
        </div>
        <button onClick={() => setShowCreateModal(true)} className="flex items-center gap-2 px-4 py-2.5 bg-primary-600 text-white text-sm font-semibold rounded-lg hover:bg-primary-700 transition-colors shadow-sm">
          <Plus className="w-4 h-4" /> Create Payment
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card title="Balance" icon={Wallet} metric={`$${(stats?.balance || 10000).toLocaleString()}`} loading={loading} />
        <Card title="Total Volume" icon={DollarSign} metric={`$${(stats?.total_volume || payments.reduce((s, p) => s + (Number(p.amount) || 0), 0)).toLocaleString()}`} loading={loading} />
        <Card title="Success Rate" icon={TrendingUp} metric={`${stats?.success_rate || (payments.length ? Math.round((payments.filter((p) => p.status === 'paid' || p.status === 'completed').length / payments.length) * 100) : 100)}%`} loading={loading} />
        <Card title="Transactions" icon={BarChart3} metric={payments.length} loading={loading} />
      </div>

      <DataTable columns={columns} data={payments} loading={loading} emptyTitle="No payments" emptyDescription="Create your first mock payment." emptyIcon={CreditCard} onRowClick={() => {}} />

      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create Payment"
        actions={
          <>
            <button onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">Cancel</button>
            <button onClick={handleCreate} disabled={!createForm.amount} className="px-4 py-2 text-sm font-semibold text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-60">Create</button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Amount</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
              <input type="number" value={createForm.amount} onChange={(e) => setCreateForm((p) => ({ ...p, amount: e.target.value }))} placeholder="0.00" min="0" step="0.01" className="w-full pl-7 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Description</label>
            <input type="text" value={createForm.description} onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))} placeholder="Payment description" className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Payment Method</label>
            <select value={createForm.method} onChange={(e) => setCreateForm((p) => ({ ...p, method: e.target.value }))} className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-primary-500">
              <option value="mock_card">Mock Credit Card</option><option value="mock_bank">Mock Bank Transfer</option><option value="mock_wallet">Mock Digital Wallet</option>
            </select>
          </div>
        </div>
      </Modal>
    </div>
  );
}
