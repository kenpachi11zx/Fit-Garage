import React, { useCallback, useEffect, useState } from 'react';
import { Trash2, Upload, Plus, Camera, X, Film, Eye, EyeOff } from 'lucide-react';
import type {
  CommunityVideo,
  ContactEnquiry,
  FacilityItem,
  Testimonial,
} from '../../types.ts';
import {
  apiRequest,
  compressImageToDataUrl,
  formatDateTime,
  uploadVideoFile,
} from '../../lib/api.ts';
import { useToast } from '../ToastContext.tsx';

type TestiPhotoMode = 'none' | 'current' | 'before_after';

const DEFAULT_ABOUT_PHOTO = '/src/assets/images/fg_dumbbell_mirror_1796738597023.jpg';

function parseFacilities(raw?: string): FacilityItem[] {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed)
      ? parsed.map((f: any) => ({
          title: String(f?.title ?? ''),
          detail: String(f?.detail ?? ''),
        }))
      : [];
  } catch {
    return [];
  }
}

export function AdminWebsite({ onWebsiteUpdated }: { onWebsiteUpdated: () => void }) {
  const { showSuccess, showError } = useToast();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [facilitiesList, setFacilitiesList] = useState<FacilityItem[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [videos, setVideos] = useState<CommunityVideo[]>([]);
  const [enquiries, setEnquiries] = useState<ContactEnquiry[]>([]);
  const [section, setSection] = useState<
    'settings' | 'about' | 'videos' | 'testimonials' | 'enquiries'
  >('settings');
  const [busy, setBusy] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [newVideo, setNewVideo] = useState({
    title: '',
    subtitle: '',
    videoUrl: '',
    posterUrl: '',
  });
  const [newTesti, setNewTesti] = useState({
    authorName: '',
    authorRole: '',
    quote: '',
    metricHighlight: '',
    photoMode: 'before_after' as TestiPhotoMode,
    beforeImageUrl: '',
    afterImageUrl: '',
  });
  const [editingPhotoId, setEditingPhotoId] = useState<number | null>(null);
  const [editPhotoState, setEditPhotoState] = useState<{
    photoMode: TestiPhotoMode;
    beforeImageUrl: string;
    afterImageUrl: string;
  }>({
    photoMode: 'current',
    beforeImageUrl: '',
    afterImageUrl: '',
  });

  const loadWebsite = useCallback(async () => {
    try {
      const res = await apiRequest<{
        settings: Record<string, string>;
        testimonials: Testimonial[];
        videos?: CommunityVideo[];
        enquiries: ContactEnquiry[];
      }>('/api/admin/website');
      setSettings(res.settings);
      setFacilitiesList(parseFacilities(res.settings.facilities_json));
      setTestimonials(res.testimonials);
      setVideos(res.videos ?? []);
      setEnquiries(res.enquiries);
    } catch (err: any) {
      showError(err.message || 'Failed to load website settings.');
    }
  }, [showError]);

  useEffect(() => {
    loadWebsite();
  }, [loadWebsite]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/website/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      showSuccess('Website content & gym details saved.');
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAboutImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1400, 0.86);
      setSettings((prev) => ({ ...prev, about_image_url: dataUrl }));
    } catch (err: any) {
      showError(err.message || 'Invalid image file.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleSaveAbout(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const cleanedFacilities = facilitiesList
        .map((f) => ({
          title: f.title.trim(),
          detail: f.detail.trim(),
        }))
        .filter((f) => f.title || f.detail);

      await apiRequest('/api/admin/website/settings', {
        method: 'PUT',
        body: JSON.stringify({
          about_title: settings.about_title || '',
          about_description: settings.about_description || '',
          about_image_url: settings.about_image_url || '',
          facilities_json: JSON.stringify(cleanedFacilities),
        }),
      });
      showSuccess('About section updated.');
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Failed to save About section.');
    } finally {
      setBusy(false);
    }
  }



  async function handleNewTestiUpload(
    slot: 'beforeImageUrl' | 'afterImageUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setNewTesti((prev) => ({ ...prev, [slot]: dataUrl }));
    } catch (err: any) {
      showError(err.message || 'Invalid image file.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleEditTestiUpload(
    slot: 'beforeImageUrl' | 'afterImageUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setEditPhotoState((prev) => ({ ...prev, [slot]: dataUrl }));
    } catch (err: any) {
      showError(err.message || 'Invalid image file.');
    } finally {
      e.target.value = '';
    }
  }

  function startEditPhotos(t: Testimonial) {
    const hasBefore = Boolean(t.before_image_url);
    const hasAfter = Boolean(t.after_image_url);
    const mode: TestiPhotoMode =
      hasBefore && hasAfter ? 'before_after' : hasAfter || hasBefore ? 'current' : 'before_after';
    setEditingPhotoId(t.id);
    setEditPhotoState({
      photoMode: mode,
      beforeImageUrl: t.before_image_url || '',
      afterImageUrl: t.after_image_url || (mode === 'current' ? t.before_image_url || '' : ''),
    });
  }

  async function handleSaveTestimonialPhotos(id: number) {
    setBusy(true);
    try {
      const payload =
        editPhotoState.photoMode === 'none'
          ? { beforeImageUrl: '', afterImageUrl: '' }
          : editPhotoState.photoMode === 'current'
            ? { beforeImageUrl: '', afterImageUrl: editPhotoState.afterImageUrl }
            : {
                beforeImageUrl: editPhotoState.beforeImageUrl,
                afterImageUrl: editPhotoState.afterImageUrl,
              };
      await apiRequest(`/api/admin/website/testimonials/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      showSuccess('Testimonial photos saved.');
      setEditingPhotoId(null);
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Failed to save testimonial photos.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTestimonial(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const beforeImageUrl =
        newTesti.photoMode === 'before_after' ? newTesti.beforeImageUrl : '';
      const afterImageUrl = newTesti.photoMode === 'none' ? '' : newTesti.afterImageUrl;

      await apiRequest('/api/admin/website/testimonials', {
        method: 'POST',
        body: JSON.stringify({
          authorName: newTesti.authorName,
          authorRole: newTesti.authorRole,
          quote: newTesti.quote,
          metricHighlight: newTesti.metricHighlight,
          beforeImageUrl,
          afterImageUrl,
        }),
      });
      showSuccess('Testimonial published.');
      setNewTesti({
        authorName: '',
        authorRole: '',
        quote: '',
        metricHighlight: '',
        photoMode: 'before_after',
        beforeImageUrl: '',
        afterImageUrl: '',
      });
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Failed to add testimonial.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleTestimonial(id: number, current: number) {
    try {
      await apiRequest(`/api/admin/website/testimonials/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: current ? false : true }),
      });
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Update failed.');
    }
  }

  async function handleDeleteTestimonial(id: number) {
    try {
      await apiRequest(`/api/admin/website/testimonials/${id}`, { method: 'DELETE' });
      if (editingPhotoId === id) setEditingPhotoId(null);
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Delete failed.');
    }
  }

  async function handleEnquiryStatus(id: number, status: 'New' | 'Reviewed' | 'Resolved') {
    try {
      await apiRequest(`/api/admin/website/enquiries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showSuccess(`Enquiry marked as ${status}.`);
      loadWebsite();
    } catch (err: any) {
      showError(err.message || 'Failed to update enquiry.');
    }
  }

  async function handleVideoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    try {
      const videoUrl = await uploadVideoFile(file);
      setNewVideo((prev) => ({
        ...prev,
        videoUrl,
        title: prev.title || file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
      }));
      showSuccess('Video uploaded. Add a short title and publish it to the homepage.');
    } catch (err: any) {
      showError(err.message || 'Failed to upload video.');
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  }

  async function handleVideoPosterUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const posterUrl = await compressImageToDataUrl(file, 900, 0.85);
      setNewVideo((prev) => ({ ...prev, posterUrl }));
    } catch (err: any) {
      showError(err.message || 'Invalid cover image.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleAddVideo(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/website/videos', {
        method: 'POST',
        body: JSON.stringify(newVideo),
      });
      showSuccess('Video reel published to homepage.');
      setNewVideo({ title: '', subtitle: '', videoUrl: '', posterUrl: '' });
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Failed to publish video reel.');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleVideo(id: number, current: number) {
    try {
      await apiRequest(`/api/admin/website/videos/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: current ? false : true }),
      });
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Failed to update video visibility.');
    }
  }

  async function handleDeleteVideo(id: number) {
    try {
      await apiRequest(`/api/admin/website/videos/${id}`, { method: 'DELETE' });
      showSuccess('Video reel deleted.');
      loadWebsite();
      onWebsiteUpdated();
    } catch (err: any) {
      showError(err.message || 'Failed to delete video reel.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-[#171719] border border-[#292929] rounded-lg w-full sm:w-fit overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {[
          { id: 'settings', label: 'Gym Info & Homepage' },
          { id: 'about', label: 'About Section' },
          { id: 'videos', label: `Videos (${videos.length})` },
          { id: 'testimonials', label: `Testimonials (${testimonials.length})` },
          { id: 'enquiries', label: `Enquiries (${enquiries.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id as any)}
            className={`min-h-[40px] px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              section === item.id ? 'bg-[#E50914] text-[#F5F5F5]' : 'text-[#A1A1AA] hover:text-[#F5F5F5]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {section === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-[#171719] border border-[#292929] rounded-xl p-4 sm:p-6 space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Gym Name</label>
              <input
                type="text"
                value={settings.gym_name || ''}
                onChange={(e) => setSettings({ ...settings, gym_name: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Tagline</label>
              <input
                type="text"
                value={settings.tagline || ''}
                onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Hero Headline</label>
            <textarea
              rows={2}
              value={settings.hero_headline || ''}
              onChange={(e) => setSettings({ ...settings, hero_headline: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Hero Subtitle</label>
            <textarea
              rows={2}
              value={settings.hero_subtitle || ''}
              onChange={(e) => setSettings({ ...settings, hero_subtitle: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
              Homepage Announcement Banner
            </label>
            <input
              type="text"
              value={settings.announcement_text || ''}
              onChange={(e) => setSettings({ ...settings, announcement_text: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Opening Hours</label>
            <input
              type="text"
              value={settings.opening_hours || ''}
              onChange={(e) => setSettings({ ...settings, opening_hours: e.target.value })}
              className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Address</label>
              <input
                type="text"
                value={settings.address || ''}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Phone</label>
              <input
                type="text"
                value={settings.phone || ''}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Currency Symbol</label>
              <input
                type="text"
                value={settings.currency_symbol || '₹'}
                onChange={(e) => setSettings({ ...settings, currency_symbol: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Google Maps Link</label>
              <input
                type="url"
                value={settings.maps_url || ''}
                onChange={(e) => setSettings({ ...settings, maps_url: e.target.value })}
                placeholder="https://maps.app.goo.gl/..."
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Registration Fee</label>
              <input
                type="number"
                value={settings.registration_fee || '1500'}
                onChange={(e) => setSettings({ ...settings, registration_fee: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Monthly Fee</label>
              <input
                type="number"
                value={settings.monthly_fee || '500'}
                onChange={(e) => setSettings({ ...settings, monthly_fee: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#292929]/80">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Gym UPI ID (UPI QR Payments)
              </label>
              <input
                type="text"
                value={settings.upi_id || ''}
                onChange={(e) => setSettings({ ...settings, upi_id: e.target.value })}
                placeholder="8811899433@ybl"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm font-mono text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
              <p className="text-[11px] text-[#71717A] mt-1">
                Members scan the dynamic QR generated for this UPI ID during checkout.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                UPI Payee Display Name
              </label>
              <input
                type="text"
                value={settings.upi_payee_name || 'Fit Garage'}
                onChange={(e) => setSettings({ ...settings, upi_payee_name: e.target.value })}
                placeholder="Fit Garage"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
            >
              {busy ? 'Saving...' : 'Save Website Settings'}
            </button>
          </div>
        </form>
      )}

      {section === 'about' && (
        <form onSubmit={handleSaveAbout} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-[#171719] border border-[#292929] rounded-xl p-6 space-y-5">
              <div>
                <h3 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
                  About Page Story & Photo
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-1">
                  Customize the headline, story text, and feature image displayed on the public About page.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  About Page Headline
                </label>
                <input
                  type="text"
                  required
                  value={settings.about_title || ''}
                  onChange={(e) => setSettings({ ...settings, about_title: e.target.value })}
                  placeholder="Built for Heavy Iron and Measurable Progress"
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                  About Description
                </label>
                <textarea
                  rows={4}
                  required
                  value={settings.about_description || ''}
                  onChange={(e) =>
                    setSettings({ ...settings, about_description: e.target.value })
                  }
                  placeholder="Describe your training environment, equipment, and coaching philosophy..."
                  className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                />
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#292929]">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#A1A1AA]">
                    Feature Photo
                  </label>
                  {settings.about_image_url && (
                    <button
                      type="button"
                      onClick={() => setSettings({ ...settings, about_image_url: '' })}
                      className="text-xs text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                    >
                      Reset to Default
                    </button>
                  )}
                </div>
                <div className="aspect-[16/10] rounded-lg overflow-hidden bg-[#090909] border border-[#292929]">
                  <img
                    src={settings.about_image_url || DEFAULT_ABOUT_PHOTO}
                    alt="About section preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#090909] border border-[#292929] rounded-lg text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAboutImageUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={settings.about_image_url || ''}
                    onChange={(e) => setSettings({ ...settings, about_image_url: e.target.value })}
                    placeholder="Or paste photo URL (optional)"
                    className="flex-1 min-w-[180px] px-3 py-1.5 bg-[#090909] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-6 bg-[#171719] border border-[#292929] rounded-xl p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
                      Facility Standards
                    </h3>
                    <p className="text-xs text-[#A1A1AA] mt-1">
                      Highlight key standards, equipment areas, or coaching promises shown beside your photo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFacilitiesList((prev) => [...prev, { title: '', detail: '' }])
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#090909] border border-[#292929] rounded-lg text-[#E50914] hover:border-[#E50914]/60 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Item
                  </button>
                </div>

                {facilitiesList.length === 0 ? (
                  <div className="p-6 text-center bg-[#090909] border border-[#292929] rounded-lg text-xs text-[#A1A1AA]">
                    No facility standards added yet. Click &ldquo;Add Item&rdquo; to create one.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {facilitiesList.map((fac, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 bg-[#090909] border border-[#292929] rounded-lg space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-[#E50914] font-semibold">
                            0{idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={fac.title}
                            onChange={(e) => {
                              const next = [...facilitiesList];
                              next[idx] = { ...next[idx], title: e.target.value };
                              setFacilitiesList(next);
                            }}
                            placeholder="Standard title (e.g. Heavy Iron & Power Area)"
                            className="flex-1 px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-sm font-medium text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setFacilitiesList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove facility standard"
                            className="p-1.5 text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={fac.detail}
                          onChange={(e) => {
                            const next = [...facilitiesList];
                            next[idx] = { ...next[idx], detail: e.target.value };
                            setFacilitiesList(next);
                          }}
                          placeholder="Short description of this standard or training area..."
                          className="w-full px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-xs text-[#D4D4D8] focus:outline-none focus:border-[#E50914]"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-3 border-t border-[#292929]">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {busy ? 'Saving...' : 'Save About Section'}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {section === 'videos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddVideo}
            className="lg:col-span-4 p-5 bg-[#171719] border border-[#292929] rounded-xl space-y-4 h-fit"
          >
            <div>
              <h3 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
                Upload Autoplay Reel
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Vertical 9:16 clips (MP4, WebM, MOV up to 40MB) autoplay muted in the homepage strip.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Video File (MP4 / WebM / MOV) *
              </label>
              <label className="inline-flex items-center justify-center gap-2 w-full px-3 py-2.5 text-xs font-semibold bg-[#090909] border border-dashed border-[#3F3F46] rounded-lg text-[#F5F5F5] hover:border-[#E50914]/70 cursor-pointer transition-colors">
                <Film className="w-4 h-4 text-[#E50914]" />
                <span>{uploadingVideo ? 'Uploading Video...' : 'Choose Video from Device'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  disabled={uploadingVideo}
                  onChange={handleVideoFileUpload}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                required
                value={newVideo.videoUrl}
                onChange={(e) => setNewVideo({ ...newVideo, videoUrl: e.target.value })}
                placeholder="Or paste /uploads/vid_... or https://...mp4"
                className="mt-2 w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>

            {newVideo.videoUrl && (
              <div className="aspect-[9/16] max-h-[260px] mx-auto w-auto rounded-xl overflow-hidden bg-[#090909] border border-[#292929]">
                <video
                  src={newVideo.videoUrl}
                  poster={newVideo.posterUrl || undefined}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Reel Headline (Line 1) *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={newVideo.title}
                onChange={(e) => setNewVideo({ ...newVideo, title: e.target.value })}
                placeholder="Morning Strength Session"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Subtitle (Line 2 · Optional)
              </label>
              <input
                type="text"
                maxLength={160}
                value={newVideo.subtitle}
                onChange={(e) => setNewVideo({ ...newVideo, subtitle: e.target.value })}
                placeholder="Heavy compound work on the floor"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#A1A1AA]">
                  Cover Poster Image (Optional)
                </label>
                {newVideo.posterUrl && (
                  <button
                    type="button"
                    onClick={() => setNewVideo((p) => ({ ...p, posterUrl: '' }))}
                    className="text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <label className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-1.5 text-xs bg-[#090909] border border-[#292929] rounded-lg text-[#F5F5F5] hover:border-[#3F3F46] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                Upload Cover Thumbnail
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleVideoPosterUpload}
                  className="hidden"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={busy || uploadingVideo}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] disabled:opacity-60 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              {busy ? 'Publishing...' : 'Publish Reel'}
            </button>
          </form>

          <div className="lg:col-span-8">
            {videos.length === 0 ? (
              <div className="bg-[#171719] border border-[#292929] rounded-xl p-10 text-center space-y-2">
                <Film className="w-8 h-8 text-[#E50914] mx-auto" />
                <div className="text-base font-semibold text-[#F5F5F5]">No Owner Reels Uploaded Yet</div>
                <p className="text-xs text-[#A1A1AA] max-w-md mx-auto">
                  Upload clips from your phone or camera on the left. Published reels automatically
                  loop muted in a vertical 9:16 showcase strip on the Fit Garage homepage.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {videos.map((v) => (
                  <div
                    key={v.id}
                    className="bg-[#171719] border border-[#292929] rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[9/16] bg-[#090909]">
                      <video
                        src={v.video_url}
                        poster={v.poster_url || undefined}
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-[#090909] via-[#090909]/75 to-transparent">
                        <div className="text-sm font-semibold text-[#F5F5F5] leading-snug line-clamp-1">
                          {v.title}
                        </div>
                        {v.subtitle && (
                          <div className="text-xs text-[#D4D4D8] mt-0.5 line-clamp-1">
                            {v.subtitle}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="p-3 flex items-center justify-between gap-2 border-t border-[#292929]">
                      <button
                        type="button"
                        onClick={() => handleToggleVideo(v.id, v.is_published ?? 1)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer transition-colors ${
                          v.is_published
                            ? 'bg-[#E50914]/10 border-[#E50914]/40 text-[#E50914]'
                            : 'bg-[#090909] border-[#292929] text-[#A1A1AA]'
                        }`}
                      >
                        {v.is_published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {v.is_published ? 'Published' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteVideo(v.id)}
                        aria-label={`Delete ${v.title}`}
                        className="p-1.5 text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'testimonials' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddTestimonial}
            className="lg:col-span-5 p-5 bg-[#171719] border border-[#292929] rounded-xl space-y-4 h-fit"
          >
            <h3 className="font-display text-xl font-bold uppercase text-[#F5F5F5]">
              Add Testimonial
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Member Name *</label>
              <input
                type="text"
                required
                value={newTesti.authorName}
                onChange={(e) => setNewTesti({ ...newTesti, authorName: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Role / Tier</label>
              <input
                type="text"
                value={newTesti.authorRole}
                onChange={(e) => setNewTesti({ ...newTesti, authorRole: e.target.value })}
                placeholder="Personal Training · 12 Weeks"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">
                Metric Outcome (Optional)
              </label>
              <input
                type="text"
                value={newTesti.metricHighlight}
                onChange={(e) => setNewTesti({ ...newTesti, metricHighlight: e.target.value })}
                placeholder="+30kg Deadlift in 12 Weeks"
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1">Quote *</label>
              <textarea
                rows={3}
                required
                value={newTesti.quote}
                onChange={(e) => setNewTesti({ ...newTesti, quote: e.target.value })}
                className="w-full px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
              />
            </div>

            {/* Transformation / Current Photo Controls */}
            <div className="pt-2 border-t border-[#292929] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#A1A1AA]">
                  Member Photos (Optional)
                </label>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#090909] border border-[#292929] rounded-lg">
                {[
                  { id: 'before_after', label: 'Before & After' },
                  { id: 'current', label: 'Current Photo' },
                  { id: 'none', label: 'Text Only' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      setNewTesti((prev) => ({
                        ...prev,
                        photoMode: opt.id as TestiPhotoMode,
                      }))
                    }
                    className={`py-1.5 px-2 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                      newTesti.photoMode === opt.id
                        ? 'bg-[#E50914] text-[#F5F5F5]'
                        : 'text-[#A1A1AA] hover:text-[#F5F5F5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {newTesti.photoMode === 'before_after' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 bg-[#090909] border border-[#292929] rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                        Before Photo
                      </span>
                      {newTesti.beforeImageUrl && (
                        <button
                          type="button"
                          onClick={() => setNewTesti((p) => ({ ...p, beforeImageUrl: '' }))}
                          className="text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                          title="Remove Before photo"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {newTesti.beforeImageUrl && (
                      <div className="aspect-[4/3] rounded overflow-hidden bg-[#171719] border border-[#292929]">
                        <img
                          src={newTesti.beforeImageUrl}
                          alt="Before preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <label className="inline-flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 text-xs bg-[#171719] border border-[#292929] rounded-md text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                      Upload Before
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleNewTestiUpload('beforeImageUrl', e)}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={newTesti.beforeImageUrl}
                      onChange={(e) =>
                        setNewTesti({ ...newTesti, beforeImageUrl: e.target.value })
                      }
                      placeholder="or paste image URL..."
                      className="w-full px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-[11px] text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>

                  <div className="p-3 bg-[#090909] border border-[#292929] rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914]">
                        After Photo
                      </span>
                      {newTesti.afterImageUrl && (
                        <button
                          type="button"
                          onClick={() => setNewTesti((p) => ({ ...p, afterImageUrl: '' }))}
                          className="text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                          title="Remove After photo"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {newTesti.afterImageUrl && (
                      <div className="aspect-[4/3] rounded overflow-hidden bg-[#171719] border border-[#292929]">
                        <img
                          src={newTesti.afterImageUrl}
                          alt="After preview"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <label className="inline-flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 text-xs bg-[#171719] border border-[#292929] rounded-md text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                      Upload After
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => handleNewTestiUpload('afterImageUrl', e)}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      value={newTesti.afterImageUrl}
                      onChange={(e) =>
                        setNewTesti({ ...newTesti, afterImageUrl: e.target.value })
                      }
                      placeholder="or paste image URL..."
                      className="w-full px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-[11px] text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </div>
              )}

              {newTesti.photoMode === 'current' && (
                <div className="p-3 bg-[#090909] border border-[#292929] rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914]">
                      Current / Progress Photo
                    </span>
                    {newTesti.afterImageUrl && (
                      <button
                        type="button"
                        onClick={() => setNewTesti((p) => ({ ...p, afterImageUrl: '' }))}
                        className="text-[#A1A1AA] hover:text-red-400 cursor-pointer"
                        title="Remove photo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {newTesti.afterImageUrl && (
                    <div className="aspect-[16/10] rounded overflow-hidden bg-[#171719] border border-[#292929]">
                      <img
                        src={newTesti.afterImageUrl}
                        alt="Current progress preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <label className="inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 text-xs bg-[#171719] border border-[#292929] rounded-md text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                    Upload Current Photo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleNewTestiUpload('afterImageUrl', e)}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={newTesti.afterImageUrl}
                    onChange={(e) =>
                      setNewTesti({ ...newTesti, afterImageUrl: e.target.value })
                    }
                    placeholder="/src/assets/images/... or https://..."
                    className="w-full px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  />
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              Publish Testimonial
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {testimonials.map((t) => {
              const hasBefore = Boolean(t.before_image_url);
              const hasAfter = Boolean(t.after_image_url);
              const isEditing = editingPhotoId === t.id;

              return (
                <div
                  key={t.id}
                  className="p-4 sm:p-5 bg-[#171719] border border-[#292929] rounded-xl space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
                    <div className="space-y-2 flex-1 min-w-0">
                      {t.metric_highlight && (
                        <div className="font-mono text-xs text-[#E50914] font-semibold">
                          {t.metric_highlight}
                        </div>
                      )}
                      <p className="text-sm text-[#F5F5F5]">"{t.quote}"</p>
                      <div className="text-xs text-[#A1A1AA]">
                        {t.author_name} · {t.author_role}
                      </div>

                      {(hasBefore || hasAfter) && !isEditing && (
                        <div className="flex flex-wrap items-center gap-3 pt-2">
                          {hasBefore && (
                            <div className="flex items-center gap-2 bg-[#090909] border border-[#292929] rounded-lg p-1.5 pr-3">
                              <img
                                src={t.before_image_url}
                                alt={`${t.author_name} before`}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded object-cover"
                              />
                              <span className="text-[11px] font-medium text-[#A1A1AA]">
                                {hasAfter ? 'Before' : 'Progress'}
                              </span>
                            </div>
                          )}
                          {hasAfter && (
                            <div className="flex items-center gap-2 bg-[#090909] border border-[#292929] rounded-lg p-1.5 pr-3">
                              <img
                                src={t.after_image_url}
                                alt={`${t.author_name} after`}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded object-cover"
                              />
                              <span className="text-[11px] font-medium text-[#E50914]">
                                {hasBefore ? 'After' : 'Current'}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingPhotoId(null) : startEditPhotos(t))}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#090909] border border-[#292929] rounded-lg text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#E50914]" />
                        {isEditing ? 'Close' : hasBefore || hasAfter ? 'Edit Photos' : 'Add Photos'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTestimonial(t.id, t.is_published ?? 1)}
                        className="min-h-[38px] px-3 py-1.5 text-xs bg-[#090909] border border-[#292929] rounded-lg text-[#F5F5F5] hover:border-[#3F3F46] cursor-pointer"
                      >
                        {t.is_published ? 'Published' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTestimonial(t.id)}
                        aria-label="Delete testimonial"
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#A1A1AA] hover:text-red-400 rounded-lg hover:bg-[#090909] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-4 border-t border-[#292929] space-y-3">
                      <div className="grid grid-cols-3 gap-1 p-1 bg-[#090909] border border-[#292929] rounded-lg max-w-sm">
                        {[
                          { id: 'before_after', label: 'Before & After' },
                          { id: 'current', label: 'Current Photo' },
                          { id: 'none', label: 'Remove Photos' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              setEditPhotoState((prev) => ({
                                ...prev,
                                photoMode: opt.id as TestiPhotoMode,
                              }))
                            }
                            className={`py-1.5 px-2 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                              editPhotoState.photoMode === opt.id
                                ? 'bg-[#E50914] text-[#F5F5F5]'
                                : 'text-[#A1A1AA] hover:text-[#F5F5F5]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {editPhotoState.photoMode === 'before_after' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="p-3 bg-[#090909] border border-[#292929] rounded-lg space-y-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA] block">
                              Before Photo
                            </span>
                            {editPhotoState.beforeImageUrl && (
                              <img
                                src={editPhotoState.beforeImageUrl}
                                alt="Before"
                                className="w-full h-28 object-cover rounded border border-[#292929]"
                              />
                            )}
                            <label className="inline-flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 text-xs bg-[#171719] border border-[#292929] rounded-md text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer">
                              <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                              Upload Before
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => handleEditTestiUpload('beforeImageUrl', e)}
                                className="hidden"
                              />
                            </label>
                            <input
                              type="text"
                              value={editPhotoState.beforeImageUrl}
                              onChange={(e) =>
                                setEditPhotoState({
                                  ...editPhotoState,
                                  beforeImageUrl: e.target.value,
                                })
                              }
                              placeholder="or paste image URL..."
                              className="w-full px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                            />
                          </div>

                          <div className="p-3 bg-[#090909] border border-[#292929] rounded-lg space-y-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914] block">
                              After Photo
                            </span>
                            {editPhotoState.afterImageUrl && (
                              <img
                                src={editPhotoState.afterImageUrl}
                                alt="After"
                                className="w-full h-28 object-cover rounded border border-[#292929]"
                              />
                            )}
                            <label className="inline-flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 text-xs bg-[#171719] border border-[#292929] rounded-md text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer">
                              <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                              Upload After
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => handleEditTestiUpload('afterImageUrl', e)}
                                className="hidden"
                              />
                            </label>
                            <input
                              type="text"
                              value={editPhotoState.afterImageUrl}
                              onChange={(e) =>
                                setEditPhotoState({
                                  ...editPhotoState,
                                  afterImageUrl: e.target.value,
                                })
                              }
                              placeholder="or paste image URL..."
                              className="w-full px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                            />
                          </div>
                        </div>
                      )}

                      {editPhotoState.photoMode === 'current' && (
                        <div className="p-3 bg-[#090909] border border-[#292929] rounded-lg space-y-2 max-w-md">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914] block">
                            Current / Progress Photo
                          </span>
                          {editPhotoState.afterImageUrl && (
                            <img
                              src={editPhotoState.afterImageUrl}
                              alt="Current"
                              className="w-full h-32 object-cover rounded border border-[#292929]"
                            />
                          )}
                          <label className="inline-flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 text-xs bg-[#171719] border border-[#292929] rounded-md text-[#F5F5F5] hover:border-[#E50914]/50 cursor-pointer">
                            <Upload className="w-3.5 h-3.5 text-[#E50914]" />
                            Upload Current Photo
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => handleEditTestiUpload('afterImageUrl', e)}
                              className="hidden"
                            />
                          </label>
                          <input
                            type="text"
                            value={editPhotoState.afterImageUrl}
                            onChange={(e) =>
                              setEditPhotoState({
                                ...editPhotoState,
                                afterImageUrl: e.target.value,
                              })
                            }
                            placeholder="or paste image URL..."
                            className="w-full px-2.5 py-1.5 bg-[#171719] border border-[#292929] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                          />
                        </div>
                      )}

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPhotoId(null)}
                          className="px-3 py-1.5 text-xs text-[#A1A1AA] hover:text-[#F5F5F5] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveTestimonialPhotos(t.id)}
                          className="px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-[#F5F5F5] bg-gradient-to-r from-[#E50914] to-[#A8000B] rounded-lg hover:from-[#FF252F] hover:to-[#C40812] shadow-[0_6px_20px_-8px_rgba(229,9,20,0.55)] cursor-pointer"
                        >
                          {busy ? 'Saving...' : 'Save Photos'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section === 'enquiries' && (
        <div className="bg-[#171719] border border-[#292929] rounded-xl overflow-hidden">
          <div className="md:hidden divide-y divide-[#292929]/70">
            {enquiries.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#A1A1AA]">
                No contact enquiries yet.
              </div>
            ) : (
              enquiries.map((enq) => (
                <div key={enq.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-[#F5F5F5]">{enq.name}</div>
                      <div className="text-xs text-[#A1A1AA] break-all">{enq.email}</div>
                      {enq.phone && (
                        <div className="text-xs text-[#71717A] font-mono">{enq.phone}</div>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#A1A1AA] tabular-nums shrink-0">
                      {formatDateTime(enq.created_at)}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#292929]/60">
                    <div className="text-xs font-semibold text-[#E50914]">{enq.subject}</div>
                    <div className="text-sm text-[#D4D4D8] mt-1">{enq.message}</div>
                  </div>
                  <select
                    value={enq.status}
                    onChange={(e) => handleEnquiryStatus(enq.id, e.target.value as any)}
                    className="w-full min-h-[40px] px-3 py-2 bg-[#090909] border border-[#292929] rounded-lg text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                  >
                    <option value="New">Status: New</option>
                    <option value="Reviewed">Status: Reviewed</option>
                    <option value="Resolved">Status: Resolved</option>
                  </select>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-[#A1A1AA] border-b border-[#292929]">
                <tr>
                  <th className="py-3.5 px-4 font-medium">Sender</th>
                  <th className="py-3.5 px-4 font-medium">Topic & Message</th>
                  <th className="py-3.5 px-4 font-medium">Received</th>
                  <th className="py-3.5 px-4 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#292929]/70">
                {enquiries.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-[#A1A1AA]">
                      No contact enquiries yet.
                    </td>
                  </tr>
                ) : (
                  enquiries.map((enq) => (
                    <tr key={enq.id}>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#F5F5F5]">{enq.name}</div>
                        <div className="text-xs text-[#A1A1AA]">{enq.email}</div>
                        {enq.phone && (
                          <div className="text-xs text-[#71717A] font-mono">{enq.phone}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="text-xs font-semibold text-[#E50914]">{enq.subject}</div>
                        <div className="text-sm text-[#D4D4D8] mt-1">{enq.message}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#A1A1AA] tabular-nums">
                        {formatDateTime(enq.created_at)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <select
                          value={enq.status}
                          onChange={(e) => handleEnquiryStatus(enq.id, e.target.value as any)}
                          className="px-2.5 py-1.5 bg-[#090909] border border-[#292929] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#E50914]"
                        >
                          <option value="New">New</option>
                          <option value="Reviewed">Reviewed</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
