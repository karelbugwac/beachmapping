'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Trash2,
  ExternalLink,
  Link2,
  Globe,
  Share2,
} from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';

interface BeachLink {
  id: string;
  label: string;
  url: string;
}

export default function ManageOwnerLinksPage() {
  const [links, setLinks] = useState<BeachLink[]>([]);
  const [loading, setLoading] = useState(true);

  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');

  useEffect(() => {
    fetch('/api/owner/beach/links', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to load external links.');
        setLinks(Array.isArray(data) ? data : []);
      })
      .catch((error: unknown) => showToast(error instanceof Error ? error.message : 'Failed to load external links.', 'error'))
      .finally(() => setLoading(false));
  }, []);

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newUrl.trim()) return;

    try {
      const response = await fetch('/api/owner/beach/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: newLabel, url: newUrl }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save link.');
      setLinks((current) => [...current, data]);
      setNewLabel('');
      setNewUrl('');
      showToast('External link saved.');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to save link.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const response = await fetch(`/api/owner/beach/links?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to remove link.');
      setLinks((current) => current.filter((link) => link.id !== id));
      showToast('External link removed.', 'destructive');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to remove link.', 'error');
    }
  };

  return (
    <div className="py-6 px-4 sm:px-6 lg:px-8 max-w-3xl mx-auto space-y-6">
      <Link
        href="/owner/dashboard"
        className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--font-button)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Owner Dashboard</span>
      </Link>

      <div className="ui-card p-6 sm:p-8 shadow-2xs space-y-6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[length:var(--font-label)] font-medium text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Online Presence</span>
          </div>
          <h1>
            External Links &amp; Social Channels
          </h1>
          <p className="mt-1">
            Connect your official Facebook page, Instagram profile, or booking portals to appear on your public beach listing.
          </p>
        </div>

        {/* Existing Links List */}
        <div className="space-y-3">
          <h2 className="ui-card-title">
            Connected Links ({links.length})
          </h2>

          {loading ? (
            <p className="py-8 text-center ui-card-body">Loading saved links...</p>
          ) : links.length === 0 ? (
            <div className="py-8 border border-dashed border-[var(--color-border)] rounded-2xl text-center ui-card-body">
              No external links added yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {links.map((link) => (
                <div
                  key={link.id}
                  className="p-3.5 border border-[var(--color-border)] rounded-2xl flex items-center justify-between gap-4 bg-[var(--color-bg)] transition-colors"
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="w-9 h-9 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] flex items-center justify-center flex-shrink-0">
                      <Globe className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="overflow-hidden">
                      <span className="font-semibold text-[length:var(--font-card-body)] text-[var(--color-title)] block truncate">
                        {link.label}
                      </span>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)] hover:underline truncate block"
                      >
                        {link.url}
                      </a>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(link.id)}
                    aria-label={`Remove ${link.label}`}
                    className="min-h-11 min-w-11 inline-flex items-center justify-center text-[var(--color-danger)] rounded-xl hover:bg-[var(--color-danger-bg)] transition-colors cursor-pointer"
                    title="Remove link"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add New Link Form */}
        <form onSubmit={handleAddLink} className="border-t border-[var(--color-border)] pt-6 space-y-4">
          <div className="flex items-center gap-2 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add New External / Social Link</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="ui-label mb-1">
                Link Title / Label *
              </label>
              <input
                type="text"
                required
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="e.g. Official Facebook Page"
                className="ui-field"
              />
            </div>

            <div>
              <label className="ui-label mb-1">
                Destination URL *
              </label>
              <input
                type="url"
                required
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://facebook.com/your-resort"
                className="ui-field"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="btn-primary"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Link</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
