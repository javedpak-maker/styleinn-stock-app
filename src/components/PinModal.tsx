import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';

interface PinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerify: (pin: string) => boolean;
  title?: string;
  subtitle?: string;
}

export const PinModal: React.FC<PinModalProps> = ({
  isOpen,
  onClose,
  onVerify,
  title = 'Enter Owner PIN',
  subtitle = 'Unlock Owner Mode to view purchase costs, margins, reports, and settings.',
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onVerify(pin.trim())) {
      setPin('');
      setError('');
      onClose();
    } else {
      setError('Incorrect 4-digit Owner PIN. Try again.');
      setPin('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
      <div className="editorial-card w-full max-w-sm p-6 animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] flex items-center justify-center text-[#0F766E]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display font-bold text-lg text-[#141619]">{title}</h3>
              <p className="text-xs text-stone-500 mt-0.5">{subtitle}</p>
            </div>
          </div>
          <button
            onClick={() => {
              setPin('');
              setError('');
              onClose();
            }}
            className="p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100"
            aria-label="Close PIN modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
              4-Digit Owner PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, ''));
                setError('');
              }}
              placeholder="••••"
              className="input-field text-center font-mono-num text-2xl tracking-[0.5em]"
            />
            {error && <p className="text-xs text-[#DC2626] font-medium mt-1.5">{error}</p>}
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError('');
                onClose();
              }}
              className="btn-secondary flex-1"
            >
              Cancel
            </button>
            <button type="submit" disabled={pin.length < 4} className="btn-primary flex-1">
              Unlock Owner Mode
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
