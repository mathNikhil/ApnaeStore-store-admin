import React, { useState } from 'react';
import { storeAdminAPI } from '../services/api';

// "See how visitors use your store" – connects the store's own free Microsoft Clarity project.
// The owner pastes the project ID (or the whole tracking code); the server keeps only the ID and the
// storefront adds Clarity's tag itself. Shown to the owner of a PUBLISHED store only.
const ClarityCard = ({ storeId, clarityId, onChange }) => {
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [confirmOff, setConfirmOff] = useState(false);

    const connect = async () => {
        setBusy(true); setError('');
        try {
            const res = await storeAdminAPI.connectClarity(storeId, input);
            if (res && res.success) { setInput(''); onChange(res.data.clarityProjectId); }
            else setError((res && res.error) || 'Could not connect. Please try again.');
        } catch (e) { setError(e.message || 'Could not connect. Please try again.'); }
        setBusy(false);
    };
    const disconnect = async () => {
        setBusy(true); setError('');
        try {
            const res = await storeAdminAPI.disconnectClarity(storeId);
            if (res && res.success) { setConfirmOff(false); onChange(null); }
            else setError((res && res.error) || 'Could not disconnect.');
        } catch (e) { setError(e.message || 'Could not disconnect.'); }
        setBusy(false);
    };

    const box = { background: 'white', padding: '20px 24px', borderRadius: 16, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: 24 };
    const btn = { border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 600, cursor: 'pointer', fontSize: 14 };
    const link = { color: '#667eea', fontWeight: 600 };

    if (clarityId) {
        return (
            <div style={box} data-testid="clarity-connected">
                <h3 style={{ margin: 0, fontSize: 16 }}>Visitor insights <span style={{ color: '#2e7d32', fontSize: 13, marginLeft: 8 }}>● Connected</span></h3>
                <p style={{ color: '#667', fontSize: 14, margin: '10px 0 14px' }}>
                    See recordings of how visitors move through your store, and heatmaps of where they tap. Free, by Microsoft Clarity.
                    New visits show up within about 2 hours.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <a href={`https://clarity.microsoft.com/projects/view/${clarityId}/dashboard`} target="_blank" rel="noopener noreferrer"
                        style={{ ...btn, background: '#667eea', color: '#fff', textDecoration: 'none' }}>Open my Clarity dashboard ↗</a>
                    {!confirmOff ? (
                        <button style={{ ...btn, background: '#f0f2f5', color: '#555' }} onClick={() => setConfirmOff(true)}>Disconnect</button>
                    ) : (
                        <span style={{ fontSize: 13 }}>Stop sending visits to Clarity?{' '}
                            <button style={{ ...btn, background: '#c62828', color: '#fff', padding: '6px 12px' }} disabled={busy} onClick={disconnect}>Yes, disconnect</button>{' '}
                            <button style={{ ...btn, background: '#f0f2f5', color: '#555', padding: '6px 12px' }} onClick={() => setConfirmOff(false)}>Cancel</button>
                        </span>
                    )}
                </div>
                {error && <p style={{ color: '#c62828', fontSize: 13 }}>{error}</p>}
                <p style={{ color: '#8e9eab', fontSize: 12, margin: '14px 0 0' }}>Clarity records how visitors use your store and hides what they type. It is good practice to say this in your privacy page.</p>
            </div>
        );
    }

    return (
        <div style={box} data-testid="clarity-connect">
            <h3 style={{ margin: 0, fontSize: 16 }}>See how visitors use your store</h3>
            <p style={{ color: '#667', fontSize: 14, margin: '10px 0' }}>
                Watch where visitors tap, where they get stuck and why they leave. Free, by Microsoft Clarity. It takes about 2 minutes:
            </p>
            <ol style={{ color: '#444', fontSize: 14, lineHeight: 1.7, paddingLeft: 20, margin: '0 0 12px' }}>
                <li>Open <a href="https://clarity.microsoft.com/" target="_blank" rel="noopener noreferrer" style={link}>clarity.microsoft.com</a> and sign in with Google or Microsoft.</li>
                <li>Click <b>New project</b>. Type your store name and your store link (your own domain if you have one, otherwise your aapnaestore.com link), then create it.</li>
                <li>On the next screen, choose <b>Install manually</b>, copy the code box and paste it below. You do not need to put it anywhere else.</li>
            </ol>
            <textarea value={input} onChange={e => setInput(e.target.value)} rows={3} data-testid="clarity-input"
                placeholder="Paste the Clarity code here"
                style={{ width: '100%', boxSizing: 'border-box', padding: 10, border: '1px solid #dde1e6', borderRadius: 10, fontSize: 13, fontFamily: 'monospace' }} />
            {error && <p style={{ color: '#c62828', fontSize: 13, margin: '8px 0 0' }}>{error}</p>}
            <div style={{ marginTop: 12 }}>
                <button style={{ ...btn, background: input.trim() ? '#667eea' : '#c9cdf5', color: '#fff' }} disabled={busy || !input.trim()} onClick={connect}>
                    {busy ? 'Connecting…' : 'Connect'}
                </button>
            </div>
        </div>
    );
};

export default ClarityCard;
