import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminTenantAPI, adminTrashAPI } from '../services/adminApi';
import Sidebar from '../components/Sidebar';
import DeleteModal from '../components/DeleteModal';
import RecycleBin from '../components/RecycleBin';
import { categoryKey, categoryLabel, categoryIcon } from '../config/categories';

const Tenants = () => {
    const [tenants, setTenants] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [deleting, setDeleting] = useState(null);
    const [tab, setTab] = useState('all');
    const [bin, setBin] = useState({ tenants: [], stores: [], trash_days: 7 });
    const [binLoading, setBinLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        const token = localStorage.getItem('adminToken');
        if (!token) {
            navigate('/login');
            return;
        }
        fetchTenants();
        fetchBin();
    }, []);

    const fetchTenants = async () => {
        try {
            const result = await adminTenantAPI.getAll();
            if (result.success) {
                setTenants(result.data);
            }
        } catch (error) {
            console.error('Error fetching tenants:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchBin = async () => {
        try {
            const r = await adminTrashAPI.list();
            if (r.success) setBin(r.data);
        } catch (e) {
            console.error('Error fetching recycle bin:', e);
        } finally {
            setBinLoading(false);
        }
    };

    // After a restore both lists change
    const reloadAll = async () => { await Promise.all([fetchTenants(), fetchBin()]); };

    const handleToggleStatus = async (id, currentStatus) => {
        const action = currentStatus === 'active' ? 'hide' : 'unhide';
        if (window.confirm(`Are you sure you want to ${action} this tenant?`)) {
            try {
                const result = await adminTenantAPI.toggleStatus(id, action);
                if (result.success) {
                    fetchTenants();
                }
            } catch (error) {
                console.error('Error toggling status:', error);
            }
        }
    };

    const handleToggleDemo = async (tenant) => {
        const makeDemo = !tenant.is_demo;
        const msg = makeDemo
            ? `Make "${tenant.company_name}" a DEMO tenant?\n\nEvery store they publish will be FREE (no payment).`
            : `Remove demo status from "${tenant.company_name}"?\n\nTheir future stores will need payment.`;
        if (window.confirm(msg)) {
            try {
                const result = await adminTenantAPI.setDemo(tenant.id, makeDemo);
                if (result.success) fetchTenants();
            } catch (error) {
                console.error('Error changing demo status:', error);
            }
        }
    };

    const handleDelete = (id, name) => setDeleting({ id, name });

    const confirmDelete = async (body) => {
        const result = await adminTenantAPI.delete(deleting.id, body);
        if (result.success) {
            setDeleting(null);
            reloadAll();
        }
    };

    const handleImpersonate = async (tenantId, tenantName) => {
        const token = localStorage.getItem('adminToken');
        try {
            const res = await fetch(`${import.meta.env.VITE_API_URL || 'https://api.aapnaestore.com'}/api/admin/impersonate/${tenantId}`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` }
            });
            const d = await res.json();
            if (d.success) {
                window.open(`https://aapnaestore.com?impersonate=${d.data.token}`, '_blank');
            } else {
                alert('Failed to impersonate: ' + d.error);
            }
        } catch(e) { alert('Error: ' + e.message); }
    };

    const filteredTenants = tenants.filter(tenant => {
        const matchSearch = tenant.company_name?.toLowerCase().includes(search.toLowerCase()) ||
                           tenant.email?.toLowerCase().includes(search.toLowerCase()) ||
                           tenant.phone?.includes(search);
        const matchFilter = filter === 'all' || tenant.status === filter;
        return matchSearch && matchFilter;
    });

    return (
        <div style={styles.container}>
            <Sidebar />
            <div style={styles.main}>
                <div style={styles.header}>
                    <h1>👥 Tenants</h1>
                    <span style={{color:'#8e9eab'}}>{tenants.length} tenants</span>
                </div>

                <div style={styles.tabs}>
                    <button style={{ ...styles.tab, ...(tab === 'all' ? styles.tabOn : {}) }} onClick={() => setTab('all')}>
                        All tenants
                    </button>
                    <button style={{ ...styles.tab, ...(tab === 'bin' ? styles.tabOn : {}) }} onClick={() => setTab('bin')}>
                        🗑️ Recycle Bin
                        {(bin.tenants.length + bin.stores.length) > 0 && <span style={styles.tabBadge}>{bin.tenants.length + bin.stores.length}</span>}
                    </button>
                </div>

                {tab === 'bin' ? (
                    <RecycleBin data={bin} loading={binLoading} reload={reloadAll} />
                ) : (<>
                <div style={styles.searchBar}>
                    <input
                        type="text"
                        placeholder="Search tenants by name, email, phone..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        style={styles.searchInput}
                    />
                    <select value={filter} onChange={(e) => setFilter(e.target.value)} style={styles.filterSelect}>
                        <option value="all">All Status</option>
                        <option value="active">Active</option>
                        <option value="hidden">Hidden</option>
                        <option value="suspended">Suspended</option>
                    </select>
                </div>

                {loading ? (
                    <div style={styles.loading}>Loading tenants...</div>
                ) : (
                    <div style={styles.tableContainer}>
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>Company</th>
                                    <th style={styles.th}>Email</th>
                                    <th style={styles.th}>Phone</th>
                                    <th style={styles.th}>Category</th>
                                    <th style={styles.th}>Joined</th>
                                    <th style={styles.th}>Plan</th>
                                    <th style={styles.th}>Stores</th>
                                    <th style={styles.th}>Demo</th>
                                    <th style={styles.th}>Status</th>
                                    <th style={styles.th}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredTenants.map(tenant => (
                                    <tr key={tenant.id}>
                                        <td style={styles.td}>
                                            <a style={styles.link} onClick={() => navigate(`/tenants/${tenant.id}`)}>
                                                {tenant.company_name}
                                            </a>
                                        </td>
                                        <td style={styles.td}>{tenant.email}</td>
                                        <td style={styles.td}>{tenant.phone}</td>
                                        <td style={styles.td}>{categoryIcon(categoryKey(tenant.business_type))} {categoryLabel(categoryKey(tenant.business_type))}</td>
                                        <td style={{color:'#8e9eab', fontSize:'12px'}}>
                                          {tenant.created_at ? new Date(tenant.created_at).toLocaleDateString('en-IN', {day:'numeric', month:'short', year:'numeric'}) : '—'}
                                        </td>
                                        <td style={styles.td}><span style={styles.planBadge}>{tenant.subscription_tier || 'Trial'}</span></td>
                                        <td style={styles.td}>{tenant.store_count || 0}</td>
                                        <td style={styles.td}>
                                            <button
                                                style={{ padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600,
                                                    background: tenant.is_demo ? 'rgba(52,152,219,0.18)' : 'rgba(142,142,142,0.15)',
                                                    color: tenant.is_demo ? '#3498db' : '#8e9eab' }}
                                                onClick={() => handleToggleDemo(tenant)}
                                                title={tenant.is_demo ? 'Demo tenant: publishes for free. Click to remove.' : 'Click to make this a demo tenant'}
                                            >
                                                {tenant.is_demo ? 'DEMO: ON' : 'Off'}
                                            </button>
                                        </td>
                                        <td style={styles.td}>
                                            <span style={{
                                                ...styles.statusBadge,
                                                background: tenant.status === 'active' ? 'rgba(46,213,115,0.15)' : 
                                                           tenant.status === 'hidden' ? 'rgba(142,142,142,0.15)' : 'rgba(231,76,60,0.15)',
                                                color: tenant.status === 'active' ? '#2ecc71' : 
                                                       tenant.status === 'hidden' ? '#8e9eab' : '#e74c3c'
                                            }}>
                                                {tenant.status || 'Active'}
                                            </span>
                                        </td>
                                        <td style={styles.td}>
                                            <button
                                                style={{ marginRight: 6, padding: '4px 10px', background: '#e8f5e9', color: '#006d2f', border: '1px solid #006d2f', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}
                                                onClick={() => handleImpersonate(tenant.id, tenant.company_name)}
                                            >
                                                🔑 Login
                                            </button>
                                            <button 
                                                style={styles.btnWarning}
                                                onClick={() => handleToggleStatus(tenant.id, tenant.status)}
                                            >
                                                {tenant.status === 'active' ? 'Hide' : 'Unhide'}
                                            </button>
                                            <button 
                                                style={styles.btnDanger}
                                                onClick={() => handleDelete(tenant.id, tenant.company_name)}
                                            >
                                                Delete
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                </>)}
            </div>
            {deleting && (
                <DeleteModal kind="tenant" name={deleting.name} onCancel={() => setDeleting(null)} onConfirm={confirmDelete} />
            )}
        </div>
    );
};

const styles = {
    container: { display: 'flex', minHeight: '100vh', background: '#f0f2f5' },
    tabs: { display: 'flex', gap: 8, marginBottom: 18, borderBottom: '2px solid #e4e7ec' },
    tab: { padding: '10px 18px', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: 14, fontWeight: 600, color: '#667085', borderBottom: '3px solid transparent', marginBottom: -2, display: 'flex', alignItems: 'center', gap: 8 },
    tabOn: { color: '#1a2332', borderBottom: '3px solid #2ecc71' },
    tabBadge: { background: '#e74c3c', color: '#fff', borderRadius: 20, fontSize: 11, padding: '1px 8px', fontWeight: 700 },
    main: { flex: 1, padding: '30px', marginLeft: '260px' },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' },
    searchBar: { display: 'flex', gap: '16px', marginBottom: '20px', flexWrap: 'wrap' },
    searchInput: { flex: 1, minWidth: '250px', padding: '12px 16px', border: '1px solid #e0e0e0', borderRadius: '10px', fontSize: '14px' },
    filterSelect: { padding: '12px 16px', border: '1px solid #e0e0e0', borderRadius: '10px', fontSize: '14px', background: '#fff' },
    tableContainer: { background: 'white', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' },
    table: { width: '100%', borderCollapse: 'collapse' },
    th: { padding: '12px 16px', textAlign: 'left', fontSize: '13px', fontWeight: '600', color: '#8e9eab', borderBottom: '2px solid #e8ecf0' },
    td: { padding: '12px 16px', fontSize: '14px', color: '#1a2332', borderBottom: '1px solid #f0f4f8' },
    link: { color: '#667eea', cursor: 'pointer', fontWeight: '600' },
    planBadge: { padding: '4px 12px', borderRadius: '20px', fontSize: '11px', fontWeight: '600', background: '#e3f2fd', color: '#1976d2' },
    statusBadge: { padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: '600', display: 'inline-block' },
    btnWarning: { padding: '6px 14px', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '600', background: '#f39c12', color: '#fff', cursor: 'pointer', margin: '0 2px' },
    btnDanger: { padding: '6px 14px', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: '600', background: '#e74c3c', color: '#fff', cursor: 'pointer', margin: '0 2px' },
    loading: { textAlign: 'center', padding: '40px', color: '#666' },
};

export default Tenants;
