import React from 'react';
import { Mic } from 'lucide-react';
import './tombol.css';

// Peristiwa dikirim langsung dari ketukan (syarat mikrofon dan suara di HP).
export const panggilSuara = () => window.dispatchEvent(new CustomEvent('k-suara'));
export const TombolSuara = () => <button type="button" className="ts-buka" aria-label="Perintah suara" title="Perintah suara" onClick={panggilSuara}><Mic /></button>;
