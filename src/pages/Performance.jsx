import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import ClarityCard from '../components/ClarityCard';
import { storeAdminAPI } from '../services/api';

// Performance report: how visitors use the live store (recordings, heatmaps) through the owner's own
// free Microsoft Clarity project. Owner only, published stores only.
const Performance = () => {
    const navigate = useNavigate();
    const [storeId, setStoreId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [live, setLive] = useState(false);
    const [clarityId, setClarityId] = useState(null);
    const isOwner = (localStorage.getItem('storeAdminRole') || 'owner') === 'owner';

    useEffect(() => {
        const token = localStorage.getItem('storeAdminToken');
        const sid = localStorage.getItem('currentStoreId');
        if (!token || !sid) { navigate(`/login${window.location.search}`); return; }
        setStoreId(sid);
        storeAdminAPI.getStoreInfo(sid)
            .then(res => {
                if (res && res.success) { setLive(res.data.status === 'published'); setClarityId(res.data.clarityProjectId || null); }
                else setFailed(true);
            })
            .catch(() => setFailed(true))
            .finally(() => setLoading(false));
    }, []);

    const card = { background: 'white', padding: '20px 24px', borderRadius: 16, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: 24 };
    const small = typeof window !== 'undefined' && window.innerWidth <= 900;

    return (
        <div style={{ display: 'flex', minHeight: '100vh', background: '#f0f2f5' }}>
            <Sidebar />
            <div className="main-content" style={{ flex: 1, padding: small ? '60px 16px 16px' : '30px', marginLeft: small ? 0 : 260 }}>
                <div style={{ marginBottom: 24 }}>
                    <h1 style={{ margin: 0 }}>📊 Performance report</h1>
                    <p style={{ color: '#8e9eab', marginTop: 4 }}>See how visitors use your store: where they tap, where they get stuck and why they leave</p>
                </div>

                {loading && <div style={card}>Loading…</div>}
                {!loading && failed && <div style={{ ...card, color: '#c62828' }}>Could not load this page. Please refresh.</div>}
                {!loading && !failed && !isOwner && <div style={card}>Only the store owner can set up the performance report.</div>}
                {!loading && !failed && isOwner && !live && (
                    <div style={card} data-testid="perf-not-live">
                        <h3 style={{ margin: 0, fontSize: 16 }}>Publish your store first</h3>
                        <p style={{ color: '#667', fontSize: 14, margin: '10px 0 0' }}>
                            The performance report works for live stores. Once your store is published, come back here and connect it in about 2 minutes.
                        </p>
                    </div>
                )}
                {!loading && !failed && isOwner && live && (
                    <>
                        <ClarityCard storeId={storeId} clarityId={clarityId} onChange={setClarityId} />
                        <div style={card}>
                            <h3 style={{ margin: 0, fontSize: 16 }}>What you will see in Clarity</h3>
                            <ul style={{ color: '#444', fontSize: 14, lineHeight: 1.8, margin: '10px 0 0', paddingLeft: 20 }}>
                                <li><b>Recordings:</b> watch real visits on your store, like looking over a shopper's shoulder.</li>
                                <li><b>Heatmaps:</b> which buttons and products get tapped, and how far people scroll.</li>
                                <li><b>Dashboard:</b> visitors, devices, where they came from, and frustration signals such as repeated taps.</li>
                            </ul>
                            <p style={{ color: '#8e9eab', fontSize: 12, margin: '12px 0 0' }}>Numbers about your orders and sales are on the Dashboard and Reports pages.</p>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default Performance;
