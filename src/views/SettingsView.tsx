import { ThemeToggle } from '../components/ThemeToggle';
import React, { useState, useEffect, useRef } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { compressImageFile } from '../lib/imageUtils';
import { uploadImageFileToCloudStorage } from '../lib/storageUtils';
import { getKarachiDateString } from '../lib/dateUtils';
import { downloadUserManualPdf, MANUAL_SECTIONS } from '../lib/userManualPdf';
import {
  verifyMasterLockBackend,
  checkServerHealth,
  createShopUserBackend,
  updateShopUserBackend,
  deleteShopUserBackend,
} from '../lib/adminApi';
import { UserProfile, UserRole, UserPermissionFlags, InvoicePaperSize } from '../types';
import { FIREBASE_CONFIG } from '../lib/firebase';
import type { MigrationProgress } from '../lib/migrationService';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { QRCodeImage } from '../components/QRCodeImage';
import { CloudImage } from '../components/CloudImage';
import { Couture3DModal } from '../components/Couture3DModal';
import {
  Settings,
  Store,
  Phone,
  DollarSign,
  FileText,
  Save,
  CheckCircle,
  Lock,
  Unlock,
  KeyRound,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  ShieldCheck,
  AlertCircle,
  Users,
  UserPlus,
  Edit3,
  Check,
  X,
  Crown,
  QrCode,
  Share2,
  Landmark,
  Download,
  Database,
  FileSpreadsheet,
  Printer,
  BookOpen,
  Globe,
  ExternalLink,
  Copy,
  CloudUpload,
  Eye,
  EyeOff,
  Power,
  RefreshCw,
  Cloud,
  CloudOff,
  Sparkles,
  Mail,
  LogIn,
  Box,
  Tags,
} from 'lucide-react';

interface SettingsViewProps {
  onOpenMigrationWizard?: () => void;
  onOpenWebsitePreview?: () => void;
}

const PERMISSION_LABELS: { key: keyof UserPermissionFlags; label: string }[] = [
  { key: 'canViewFinancials', label: 'View Financial Reports & P&L' },
  { key: 'canManageInventory', label: 'Add & Edit Dress Inventory' },
  { key: 'canManageBookings', label: 'Create & Edit Rental Bookings' },
  { key: 'canManageHandoversReturns', label: 'Process Pickups & Returns' },
  { key: 'canManageSales', label: 'Create Direct Sales (POS)' },
  { key: 'canManageCustomers', label: 'Manage Client CRM Profiles' },
  { key: 'canManageCustomOrders', label: 'Manage Custom Dress Orders' },
  { key: 'canManageWebsite', label: 'Publish & Update Website Catalog' },
  { key: 'canDeleteRecords', label: 'Delete Bookings / Invoices' },
  { key: 'canManageSettings', label: 'Modify Boutique Settings' },
];

const DEFAULT_ROLE_PERMISSION_PRESETS: Record<UserRole, UserPermissionFlags> = {
  owner: {
    canViewFinancials: true,
    canManageInventory: true,
    canManageBookings: true,
    canManageHandoversReturns: true,
    canManageSales: true,
    canManageCustomers: true,
    canManageCustomOrders: true,
    canDeleteRecords: true,
    canManageSettings: true,
    canManageWebsite: true,
  },
  manager: {
    canViewFinancials: true,
    canManageInventory: true,
    canManageBookings: true,
    canManageHandoversReturns: true,
    canManageSales: true,
    canManageCustomers: true,
    canManageCustomOrders: true,
    canDeleteRecords: false,
    canManageSettings: false,
    canManageWebsite: true,
  },
  staff: {
    canViewFinancials: false,
    canManageInventory: false,
    canManageBookings: true,
    canManageHandoversReturns: true,
    canManageSales: true,
    canManageCustomers: true,
    canManageCustomOrders: true,
    canDeleteRecords: false,
    canManageSettings: false,
    canManageWebsite: false,
  },
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenMigrationWizard,
  onOpenWebsitePreview,
}) => {
  const {
    settings,
    updateSettings,
    language,
    setLanguage,
    lockApp,
    toggleAppLock,
    addAppPassword,
    removeAppPassword,
    currentUser,
    staffMembers,
    firebaseUser,
    accountStatus,
    isLocalOfflineSession,
    shopId,
    syncStatus,
    lastSyncedAt,
    cloudSyncEnabled,
    pendingCloudChanges,
    setCloudSyncEnabled,
    connectCloudShop,
    refreshShopUsers,
    cloudBackups,
    createCloudBackup,
    restoreCloudBackup,
    publishWebsiteCatalog,
    products,
    categories,
    bookings,
    sales,
    customers,
    exportBoutiqueBackup,
    importBoutiqueBackup,
    hasPermission,
    formatPKR,
  } = useBoutique();

  const isCloudSession = Boolean(firebaseUser && accountStatus === 'active' && shopId);
  const isOwner = currentUser.role === 'owner';

  // Firebase Cloud Connection & Start New Shop Studio state
  const [showNewShopStudio, setShowNewShopStudio] = useState<boolean>(isLocalOfflineSession);
  const [newCloudShopName, setNewCloudShopName] = useState(settings.businessName || 'BOUTIQUE RSP');
  const [newCloudShopId, setNewCloudShopId] = useState(() =>
    isLocalOfflineSession ? 'shadi-boutiques-main' : `boutique-rsp-${Date.now().toString(36).slice(-5)}`
  );
  const [shopIdManuallyEdited, setShopIdManuallyEdited] = useState(false);
  const [newShopDataMode, setNewShopDataMode] = useState<'migrate_local' | 'fresh_shop'>(
    isLocalOfflineSession ? 'migrate_local' : 'fresh_shop'
  );
  const [cloudAuthMode, setCloudAuthMode] = useState<'email_create' | 'email_signin'>('email_create');
  const [cloudAuthEmail, setCloudAuthEmail] = useState('');
  const [cloudAuthPassword, setCloudAuthPassword] = useState('');
  const [showCloudAuthPwd, setShowCloudAuthPwd] = useState(false);
  const [connectingCloudShop, setConnectingCloudShop] = useState(false);
  const [cloudConnectError, setCloudConnectError] = useState<string | null>(null);
  const [cloudConnectSuccess, setCloudConnectSuccess] = useState<string | null>(null);
  const [cloudConnectNeedsHint, setCloudConnectNeedsHint] = useState(false);
  const [cloudShopProgress, setCloudShopProgress] = useState<MigrationProgress | null>(null);
  const [copiedLiveDomain, setCopiedLiveDomain] = useState(false);
  const [show3DPreviewModal, setShow3DPreviewModal] = useState(false);
  const liveHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${FIREBASE_CONFIG.projectId}/authentication/settings`;

  // Firebase Connection Password / Lock Gate state
  const [firebaseGateUnlocked, setFirebaseGateUnlocked] = useState(false);
  const [firebaseLockInput, setFirebaseLockInput] = useState('');
  const [showFirebaseLockPwd, setShowFirebaseLockPwd] = useState(false);
  const [verifyingFirebaseLock, setVerifyingFirebaseLock] = useState(false);
  const [firebaseLockError, setFirebaseLockError] = useState('');
  const [newFirebasePin, setNewFirebasePin] = useState('');
  const [firebasePinStatus, setFirebasePinStatus] = useState<string | null>(null);

  const hashSecretSha256 = async (plain: string): Promise<string> => {
    const data = new TextEncoder().encode(plain);
    const hashBuf = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  };

  const toSlug = (val: string) =>
    val
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'boutique-rsp';

  const handleGenerateUniqueShopId = () => {
    setShopIdManuallyEdited(true);
    setNewCloudShopId(`${toSlug(newCloudShopName)}-${Date.now().toString(36).slice(-4)}`);
  };

  const handleConnectNewCloudShop = async (
    authMethod: 'existing_session' | 'google' | 'email_signin' | 'email_create'
  ) => {
    setCloudConnectError(null);
    setCloudConnectSuccess(null);
    setCloudConnectNeedsHint(false);

    if (!newCloudShopName.trim()) {
      setCloudConnectError('Please enter a Shop / Boutique Name.');
      return;
    }
    if ((authMethod === 'email_signin' || authMethod === 'email_create') && (!cloudAuthEmail.trim() || cloudAuthPassword.length < 6)) {
      setCloudConnectError('Please enter a valid email address and password (minimum 6 characters).');
      return;
    }

    setConnectingCloudShop(true);
    setCloudShopProgress(null);
    try {
      const res = await connectCloudShop({
        authMethod,
        email: cloudAuthEmail.trim(),
        password: cloudAuthPassword,
        shopName: newCloudShopName.trim(),
        shopIdSlug: newCloudShopId.trim() || toSlug(newCloudShopName),
        ownerName: formData.ownerName || settings.ownerName || 'RANA ASIM',
        phone: formData.phone || settings.phone,
        dataMode: newShopDataMode,
        onProgress: setCloudShopProgress,
      });

      if (res.success) {
        setCloudAuthPassword('');
        setCloudConnectSuccess(
          `Connected to Firebase Cloud! Active Shop ID: "${res.shopId}". All records are now synced to Firestore.`
        );
        setShowNewShopStudio(false);
      } else {
        setCloudConnectError(res.error || 'Failed to connect Firebase Cloud shop.');
        if (res.needsProviderHint) setCloudConnectNeedsHint(true);
      }
    } finally {
      setConnectingCloudShop(false);
    }
  };

  const [formData, setFormDataRaw] = useState({
    ...settings,
    invoicePaperSize: (settings.invoicePaperSize || 'a4') as InvoicePaperSize,
    socialLinks: {
      instagram: '',
      facebook: '',
      tiktok: '',
      youtube: '',
      website: '',
      googleMaps: '',
      showWhatsappQrOnBill: true,
      showSocialQrOnBill: true,
      customQrLinks: [],
      ...(settings.socialLinks || {}),
    },
    bankDetails: {
      bankName: '',
      accountTitle: settings.ownerName || 'RANA ASIM',
      accountNumber: '',
      iban: '',
      easypaisaNumber: '',
      jazzcashNumber: '',
      showBankOnBill: false,
      ...(settings.bankDetails || {}),
    },
    websiteConfig: {
      enabled: true,
      slug: 'boutique-rsp',
      headline: 'Royal Pakistani Bridal & Groom Couture',
      subheadline: 'Handcrafted Zardozi Lehengas, Signature Maxis & Sherwanis.',
      announcementBanner: '',
      webhookUrl: '',
      autoSyncOnChange: true,
      showPrices: true,
      showAvailabilityBadge: true,
      ...(settings.websiteConfig || {}),
    },
    showcase3D: {
      enabled: true,
      connectAllCategories: true,
      connectedCategories: categories.map((c) => c.name),
      defaultCategory: categories[0]?.name || 'BRIDAL LEHENGA',
      autoCycleDresses: true,
      cycleIntervalSeconds: 6,
      showPricesIn3D: true,
      ...(settings.showcase3D || {}),
    },
  });

  // Any edit made by the user marks the form as "dirty" so a cloud sync can never overwrite what is being typed.
  const formDirtyRef = useRef(false);
  const setFormData: typeof setFormDataRaw = (value) => {
    formDirtyRef.current = true;
    setFormDataRaw(value);
  };

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);

  useEffect(() => {
    // User has unsaved typing in this form: keep it, do NOT replace with incoming cloud values.
    if (formDirtyRef.current) return;
    setFormDataRaw((prev) => ({
      ...prev,
      ...settings,
      invoicePaperSize: (settings.invoicePaperSize || 'a4') as InvoicePaperSize,
      socialLinks: {
        instagram: '',
        facebook: '',
        tiktok: '',
        youtube: '',
        website: '',
        googleMaps: '',
        showWhatsappQrOnBill: true,
        showSocialQrOnBill: true,
        customQrLinks: [],
        ...(settings.socialLinks || {}),
      },
      bankDetails: {
        bankName: '',
        accountTitle: settings.ownerName || 'RANA ASIM',
        accountNumber: '',
        iban: '',
        easypaisaNumber: '',
        jazzcashNumber: '',
        showBankOnBill: false,
        ...(settings.bankDetails || {}),
      },
      websiteConfig: {
        enabled: true,
        slug: 'boutique-rsp',
        headline: 'Royal Pakistani Bridal & Groom Couture',
        subheadline: 'Handcrafted Zardozi Lehengas, Signature Maxis & Sherwanis.',
        announcementBanner: '',
        webhookUrl: '',
        autoSyncOnChange: true,
        showPrices: true,
        showAvailabilityBadge: true,
        ...(settings.websiteConfig || {}),
      },
      showcase3D: {
        enabled: true,
        connectAllCategories: true,
        connectedCategories: categories.map((c) => c.name),
        defaultCategory: categories[0]?.name || 'BRIDAL LEHENGA',
        autoCycleDresses: true,
        cycleIntervalSeconds: 6,
        showPricesIn3D: true,
        ...(settings.showcase3D || {}),
      },
    }));
  }, [settings]);

  // Backend health status (checks if Admin SDK credentials are configured for multi-user writes)
  const [adminHealth, setAdminHealth] = useState<{
    checked: boolean;
    adminConfigured: boolean;
    message?: string | null;
  }>({ checked: false, adminConfigured: true, message: null });

  useEffect(() => {
    checkServerHealth().then((h) =>
      setAdminHealth({
        checked: true,
        adminConfigured: Boolean(h.adminConfigured),
        message: h.adminMessage || null,
      })
    );
  }, []);

  // Custom QR links
  const [customQrLabel, setCustomQrLabel] = useState('');
  const [customQrUrl, setCustomQrUrl] = useState('');

  // Website Publish state
  const [publishingWebsite, setPublishingWebsite] = useState(false);
  const [websiteNotice, setWebsiteNotice] = useState<string | null>(null);
  const [websiteError, setWebsiteError] = useState<string | null>(null);
  const [copiedPublicUrl, setCopiedPublicUrl] = useState(false);

  // Backup / Restore states
  const [pendingBackupData, setPendingBackupData] = useState<Record<string, unknown> | null>(null);
  const [pendingCloudRestoreId, setPendingCloudRestoreId] = useState<string | null>(null);
  const [creatingCloudBackup, setCreatingCloudBackup] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  // Backend-verified Master Registration Lock token (in-memory only, never stored in localStorage!)
  const [masterToken, setMasterToken] = useState<string | null>(null);
  const [lockPinInput, setLockPinInput] = useState('');
  const [verifyingMaster, setVerifyingMaster] = useState(false);
  const [lockPinError, setLockPinError] = useState('');

  // App Lock quick key form
  const [newPwdLabel, setNewPwdLabel] = useState('');
  const [newPwdCode, setNewPwdCode] = useState('');

  // Cloud User Registration & Permission Form (Owner Only, Master-Lock Gated)
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showNewUserPwd, setShowNewUserPwd] = useState(false);
  const [newUserRole, setNewUserRole] = useState<UserRole>('staff');
  const [newUserTitle, setNewUserTitle] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserFlags, setNewUserFlags] = useState<UserPermissionFlags>(
    DEFAULT_ROLE_PERMISSION_PRESETS.staff
  );
  const [creatingUser, setCreatingUser] = useState(false);

  const [staffStatusMsg, setStaffStatusMsg] = useState<string | null>(null);
  const [staffErrorMsg, setStaffErrorMsg] = useState<string | null>(null);
  const [logoErrorMsg, setLogoErrorMsg] = useState<string | null>(null);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudSyncMsg, setCloudSyncMsg] = useState<string | null>(null);
  const handleToggleCloudSync = async () => {
    if (cloudSyncBusy) return;
    setCloudSyncBusy(true);
    setCloudSyncMsg(null);
    const res = await setCloudSyncEnabled(!cloudSyncEnabled);
    setCloudSyncBusy(false);
    if (!res.success) {
      setCloudSyncMsg(res.error || 'Could not change cloud sync. Please try again.');
    }
  };
  const [staffToDelete, setStaffToDelete] = useState<UserProfile | null>(null);
  const [passwordToDelete, setPasswordToDelete] = useState<{ id: string; label: string } | null>(
    null
  );

  // Inline Edit User
  const [editingStaffUid, setEditingStaffUid] = useState<string | null>(null);
  const [savingUserEdit, setSavingUserEdit] = useState(false);
  const [editStaffForm, setEditStaffForm] = useState<{
    name: string;
    role: UserRole;
    title: string;
    phone: string;
    permissionFlags: UserPermissionFlags;
  }>({
    name: '',
    role: 'staff',
    title: '',
    phone: '',
    permissionFlags: DEFAULT_ROLE_PERMISSION_PRESETS.staff,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(formData);
    formDirtyRef.current = false;
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoUploading(true);
    setLogoErrorMsg(null);
    try {
      let url = '';
      if (isCloudSession && navigator.onLine) {
        try {
          url = await uploadImageFileToCloudStorage(shopId, 'branding', file);
        } catch (err) {
          const reason = err instanceof Error ? err.message : 'Unknown error';
          setLogoErrorMsg(`Logo cloud par upload nahi hua (${reason}).`);
          url = '';
        }
      }
      if (!url) {
        url = await compressImageFile(file, 500, 0.85);
      }
      setFormData((prev) => ({ ...prev, logoUrl: url }));
    } catch {
      setLogoErrorMsg('Failed to process logo image. Please try another image.');
    } finally {
      setLogoUploading(false);
      e.target.value = '';
    }
  };

  const handleVerifyMasterLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setLockPinError('');
    if (!lockPinInput.trim()) return;
    setVerifyingMaster(true);
    try {
      const res = await verifyMasterLockBackend(lockPinInput.trim(), firebaseUser?.uid);
      if (res.ok && res.masterToken) {
        setMasterToken(res.masterToken);
        setFirebaseGateUnlocked(true);
        setLockPinInput('');
      } else {
        setLockPinError(res.error || 'Verification failed. Invalid security code.');
      }
    } catch {
      setLockPinError('Unable to contact verification service.');
    } finally {
      setVerifyingMaster(false);
    }
  };

  const handleVerifyFirebaseLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setFirebaseLockError('');
    const candidate = firebaseLockInput.trim();
    if (!candidate) return;
    setVerifyingFirebaseLock(true);
    try {
      const storedHash = formData.firebaseConnectionPinHash || settings.firebaseConnectionPinHash;
      if (storedHash) {
        const candidateHash = await hashSecretSha256(candidate);
        if (candidateHash === storedHash) {
          setFirebaseGateUnlocked(true);
          setShowNewShopStudio(true);
          setFirebaseLockInput('');
          return;
        }
      }

      const matchesCounterPin = (settings.appPasswords || []).some((p) => p.code === candidate);
      if (matchesCounterPin) {
        setFirebaseGateUnlocked(true);
        setShowNewShopStudio(true);
        setFirebaseLockInput('');
        return;
      }

      const res = await verifyMasterLockBackend(candidate, firebaseUser?.uid);
      if (res.ok && res.masterToken) {
        setMasterToken(res.masterToken);
        setFirebaseGateUnlocked(true);
        setShowNewShopStudio(true);
        setFirebaseLockInput('');
        return;
      }

      setFirebaseLockError(
        res.error && !res.error.includes('Invalid')
          ? res.error
          : 'Invalid Firebase connection password or Master Security Code.'
      );
    } catch {
      setFirebaseLockError('Unable to verify Firebase connection lock.');
    } finally {
      setVerifyingFirebaseLock(false);
    }
  };

  const handleSaveFirebasePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFirebasePinStatus(null);
    const cleanPin = newFirebasePin.trim();
    if (cleanPin.length < 4) {
      setFirebasePinStatus('Please enter at least 4 characters for the Firebase password.');
      return;
    }
    const pinHash = await hashSecretSha256(cleanPin);
    const updated = {
      ...formData,
      isFirebaseConnectionLocked: true,
      firebaseConnectionPinHash: pinHash,
    };
    setFormData(updated);
    await updateSettings(updated);
    formDirtyRef.current = false;
    setNewFirebasePin('');
    setFirebasePinStatus('Firebase Connection Password updated and lock enabled.');
  };

  const handleToggleFirebaseLock = async (nextLocked: boolean) => {
    setFirebasePinStatus(null);
    const updated = {
      ...formData,
      isFirebaseConnectionLocked: nextLocked,
    };
    setFormData(updated);
    await updateSettings(updated);
    formDirtyRef.current = false;
    if (!nextLocked) {
      setFirebaseGateUnlocked(true);
    }
    setFirebasePinStatus(
      nextLocked
        ? 'Firebase Connection Lock is now ON.'
        : 'Firebase Connection Lock disabled.'
    );
  };

  const handleClearFirebaseCustomPin = async () => {
    setFirebasePinStatus(null);
    const updated = {
      ...formData,
      firebaseConnectionPinHash: '',
    };
    setFormData(updated);
    await updateSettings(updated);
    formDirtyRef.current = false;
    setFirebasePinStatus(
      'Custom Firebase password cleared. Only Owner Master Security Lock & Counter Keys remain active.'
    );
  };

  const handleAddPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPwdCode.trim()) return;
    await addAppPassword(newPwdLabel.trim() || 'Counter Access Key', newPwdCode.trim());
    setNewPwdLabel('');
    setNewPwdCode('');
  };

  const handleRegisterCloudUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setStaffErrorMsg(null);
    setStaffStatusMsg(null);
    if (!firebaseUser || !masterToken) {
      setStaffErrorMsg('Please verify your Master Security Lock first.');
      return;
    }
    if (!newUserName.trim() || !newUserEmail.trim() || newUserPassword.length < 6) {
      setStaffErrorMsg('Provide full name, valid email, and password (min 6 characters).');
      return;
    }

    setCreatingUser(true);
    try {
      const idToken = await firebaseUser.getIdToken(true);
      const res = await createShopUserBackend(idToken, masterToken, {
        name: newUserName.trim(),
        email: newUserEmail.trim(),
        password: newUserPassword,
        role: newUserRole,
        phone: newUserPhone.trim(),
        title:
          newUserTitle.trim() ||
          (newUserRole === 'owner'
            ? 'Co-Owner'
            : newUserRole === 'manager'
            ? 'Showroom Manager'
            : 'Boutique Staff'),
        permissions: PERMISSION_LABELS.filter((p) => newUserFlags[p.key])
          .map((p) => p.label)
          .join(', '),
        permissionFlags: newUserFlags,
      });

      if (!res.ok || !res.user) {
        setStaffErrorMsg(res.error || 'Failed to register user account.');
        return;
      }

      await refreshShopUsers();
      setStaffStatusMsg(
        `Registered cloud account for "${res.user.name}" (${res.user.email}) as ${res.user.role.toUpperCase()}.`
      );
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserTitle('');
      setNewUserPhone('');
      setNewUserRole('staff');
      setNewUserFlags(DEFAULT_ROLE_PERMISSION_PRESETS.staff);
    } catch (err) {
      setStaffErrorMsg(err instanceof Error ? err.message : 'Account registration error.');
    } finally {
      setCreatingUser(false);
    }
  };

  const startEditStaffMember = (member: UserProfile) => {
    setEditingStaffUid(member.uid);
    setEditStaffForm({
      name: member.name,
      role: member.role,
      title: member.title || '',
      phone: member.phone || '',
      permissionFlags: {
        ...DEFAULT_ROLE_PERMISSION_PRESETS[member.role || 'staff'],
        ...(member.permissionFlags || {}),
      },
    });
  };

  const handleSaveStaffEdit = async (uid: string) => {
    setStaffErrorMsg(null);
    if (!firebaseUser || !masterToken) {
      setStaffErrorMsg('Master Security Lock verification is required before modifying accounts.');
      return;
    }
    setSavingUserEdit(true);
    try {
      const idToken = await firebaseUser.getIdToken(true);
      const res = await updateShopUserBackend(idToken, masterToken, uid, {
        name: editStaffForm.name.trim(),
        role: editStaffForm.role,
        title: editStaffForm.title.trim(),
        phone: editStaffForm.phone.trim(),
        permissionFlags: editStaffForm.permissionFlags,
        permissions: PERMISSION_LABELS.filter((p) => editStaffForm.permissionFlags[p.key])
          .map((p) => p.label)
          .join(', '),
      });
      if (!res.ok) {
        setStaffErrorMsg(res.error || 'Failed to update user account.');
        return;
      }
      setEditingStaffUid(null);
      await refreshShopUsers();
      setStaffStatusMsg(`Updated account & permissions for "${editStaffForm.name.trim()}".`);
    } catch (err) {
      setStaffErrorMsg(err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleToggleUserStatus = async (member: UserProfile) => {
    setStaffErrorMsg(null);
    if (!firebaseUser || !masterToken) {
      setStaffErrorMsg('Unlock the Master Security Gate first to activate or deactivate accounts.');
      return;
    }
    const nextStatus = member.status === 'deactivated' ? 'active' : 'deactivated';
    try {
      const idToken = await firebaseUser.getIdToken(true);
      const res = await updateShopUserBackend(idToken, masterToken, member.uid, {
        status: nextStatus,
      });
      if (!res.ok) {
        setStaffErrorMsg(res.error || 'Failed to change user status.');
        return;
      }
      await refreshShopUsers();
      setStaffStatusMsg(
        `${member.name} is now ${nextStatus === 'active' ? 'ACTIVE' : 'DEACTIVATED'}.`
      );
    } catch (err) {
      setStaffErrorMsg(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const confirmDeleteStaffMember = async () => {
    if (!staffToDelete) return;
    const member = staffToDelete;
    setStaffToDelete(null);
    setStaffErrorMsg(null);
    if (!firebaseUser || !masterToken) {
      setStaffErrorMsg('Master Security Lock verification is required before removing an account.');
      return;
    }
    try {
      const idToken = await firebaseUser.getIdToken(true);
      const res = await deleteShopUserBackend(idToken, masterToken, member.uid);
      if (!res.ok) {
        setStaffErrorMsg(res.error || 'Failed to remove user access.');
      } else {
        await refreshShopUsers();
        setStaffStatusMsg(`Removed "${member.name}" from ${settings.businessName}.`);
      }
    } catch (err) {
      setStaffErrorMsg(err instanceof Error ? err.message : 'Removal failed.');
    }
  };

  const handlePublishWebsiteNow = async () => {
    setPublishingWebsite(true);
    setWebsiteError(null);
    setWebsiteNotice(null);
    try {
      await updateSettings(formData);
      formDirtyRef.current = false;
      const res = await publishWebsiteCatalog(formData);
      if (res.success) {
        setWebsiteNotice(
          `Published ${res.count ?? 0} catalog outfits, categories & boutique branding live to your public website!`
        );
      } else {
        setWebsiteError(res.error || 'Failed to publish website catalog.');
      }
    } finally {
      setPublishingWebsite(false);
    }
  };

  const publicWebsiteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?view=website&shop=${encodeURIComponent(shopId)}`
      : '';

  const insertUrduShraitsSample = () => {
    const urduSample = `1. کرائے کا لباس مقررہ واپسی کی تاریخ کو شام 8 بجے تک اصل پیکنگ میں واپس کرنا لازمی ہے۔
2. لباس کے تمام میچنگ لوازمات (دوپٹہ، کین کین، کُلہ، وغیرہ) بغیر کسی اضافی چارج کے شامل ہیں اور مکمل حالت میں واپس کرنا ہوں گے۔
3. زردوزی، تلہ اور کڑھائی پر براہ راست استری نہ لگائیں اور پرفیوم/سپرے سے بچائیں۔
4. سیکیورٹی امانت (کیش یا اصل شناختی کارڈ) سپردگی کے وقت لازمی ہوگی اور لباس کے تسلی بخش معائنے پر واپس کی جائے گی۔
5. ایڈوانس بکنگ کینسل کرنے کی صورت میں قابلِ واپسی نہیں ہوگی۔`;
    setFormData((prev) => ({
      ...prev,
      billShraits: prev.billShraits ? `${prev.billShraits}\n${urduSample}` : urduSample,
    }));
  };

  const handleAddCustomQrLink = () => {
    const label = customQrLabel.trim();
    const url = customQrUrl.trim();
    if (!label || !url) return;
    setFormData((prev) => ({
      ...prev,
      socialLinks: {
        ...prev.socialLinks,
        customQrLinks: [
          ...(prev.socialLinks.customQrLinks || []),
          { id: 'qr-' + Date.now(), label, url },
        ],
      },
    }));
    setCustomQrLabel('');
    setCustomQrUrl('');
  };

  const handleRemoveCustomQrLink = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      socialLinks: {
        ...prev.socialLinks,
        customQrLinks: (prev.socialLinks.customQrLinks || []).filter((item) => item.id !== id),
      },
    }));
  };

  const triggerDownload = (filename: string, content: string, mimeType: string) => {
    const payload = mimeType.includes('csv') ? '\uFEFF' + content : content;
    const blob = new Blob([payload], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadBackup = () => {
    const snapshot = exportBoutiqueBackup();
    const dateTag = getKarachiDateString();
    triggerDownload(
      `boutique-rsp-backup-${dateTag}.json`,
      JSON.stringify(snapshot, null, 2),
      'application/json'
    );
    setBackupError(null);
    setBackupMessage('Full boutique backup downloaded successfully.');
    setTimeout(() => setBackupMessage(null), 4000);
  };

  const handleCreateCloudBackup = async () => {
    setCreatingCloudBackup(true);
    setBackupError(null);
    setBackupMessage(null);
    const res = await createCloudBackup();
    setCreatingCloudBackup(false);
    if (res.success) {
      setBackupMessage('Cloud snapshot saved securely inside your boutique Firestore archive.');
    } else {
      setBackupError(res.error || 'Failed to save cloud snapshot.');
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      setPendingBackupData(parsed);
    } catch {
      setBackupError('Invalid JSON file. Please choose a valid BOUTIQUE RSP backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const exportCsv = (type: 'inventory' | 'bookings' | 'sales' | 'customers') => {
    const dateTag = getKarachiDateString();
    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (type === 'inventory') {
      headers = [
        'ID',
        'SKU',
        'Name',
        'Category',
        'Subcategory',
        'Color',
        'Fabric',
        'Size',
        'Status',
        'Qty',
        'Rental PKR',
        'Sale PKR',
        'Cost PKR',
      ];
      rows = products.map((p) => [
        p.id,
        p.sku || '',
        p.name,
        p.category,
        p.subcategory,
        p.color,
        p.fabric,
        p.size,
        p.status,
        p.availableQuantity,
        p.defaultRentalPrice,
        p.defaultSellingPrice,
        p.purchasePrice,
      ]);
    } else if (type === 'bookings') {
      headers = [
        'Booking #',
        'Client',
        'Phone',
        'Dress',
        'Pickup Date',
        'Event Date',
        'Return Date',
        'Agreed Rate',
        'Advance Paid',
        'Balance Due',
        'Status',
      ];
      rows = bookings.map((b) => [
        b.bookingNumber,
        b.customerName,
        b.customerPhone,
        b.productName,
        b.deliveryDate,
        b.eventDate,
        b.expectedReturnDate,
        b.negotiatedRentalPrice,
        b.advancePaid,
        b.remainingBalance,
        b.status,
      ]);
    } else if (type === 'sales') {
      headers = [
        'Invoice #',
        'Date',
        'Client',
        'Phone',
        'Dress',
        'Final Amount',
        'Paid',
        'Balance',
        'Status',
        'Method',
      ];
      rows = sales.map((s) => [
        s.invoiceNumber,
        s.saleDate,
        s.customerName,
        s.customerPhone,
        s.productName,
        s.finalAmount,
        s.paidAmount,
        s.remainingBalance,
        s.paymentStatus,
        s.paymentMethod,
      ]);
    } else {
      headers = [
        'ID',
        'Name',
        'Phone',
        'WhatsApp',
        'Address',
        'Total Bookings',
        'Total Sales',
        'Total Spent',
        'Pending Balance',
      ];
      rows = customers.map((c) => [
        c.id,
        c.name,
        c.phone,
        c.whatsapp,
        c.address,
        c.totalBookings,
        c.totalSales,
        c.totalSpent,
        c.pendingBalance,
      ]);
    }

    const csv = [
      headers.map(escapeCsv).join(','),
      ...rows.map((r) => r.map(escapeCsv).join(',')),
    ].join('\n');
    triggerDownload(`boutique-rsp-${type}-${dateTag}.csv`, csv, 'text/csv;charset=utf-8;');
    setBackupMessage(`Exported ${type} CSV (${rows.length} rows).`);
    setTimeout(() => setBackupMessage(null), 3500);
  };

  const whatsappCleanPreview = (formData.whatsapp || '').replace(/[^0-9]/g, '');
  const standardWaPreview = whatsappCleanPreview.startsWith('0')
    ? '92' + whatsappCleanPreview.slice(1)
    : whatsappCleanPreview;
  const previewQrList: { label: string; url: string }[] = [];
  if (formData.socialLinks.instagram?.trim())
    previewQrList.push({ label: 'Instagram', url: formData.socialLinks.instagram.trim() });
  if (formData.socialLinks.facebook?.trim())
    previewQrList.push({ label: 'Facebook', url: formData.socialLinks.facebook.trim() });
  if (formData.socialLinks.tiktok?.trim())
    previewQrList.push({ label: 'TikTok', url: formData.socialLinks.tiktok.trim() });
  if (formData.socialLinks.youtube?.trim())
    previewQrList.push({ label: 'YouTube', url: formData.socialLinks.youtube.trim() });
  if (formData.socialLinks.website?.trim())
    previewQrList.push({ label: 'Website', url: formData.socialLinks.website.trim() });
  if (formData.socialLinks.googleMaps?.trim())
    previewQrList.push({ label: 'Location Map', url: formData.socialLinks.googleMaps.trim() });
  if (formData.socialLinks.showWhatsappQrOnBill && standardWaPreview) {
    previewQrList.push({ label: 'WhatsApp Chat', url: `https://wa.me/${standardWaPreview}` });
  }
  (formData.socialLinks.customQrLinks || []).forEach((item) => {
    if (item.label.trim() && item.url.trim())
      previewQrList.push({ label: item.label.trim(), url: item.url.trim() });
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <ThemeToggle />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#C5A85C]" />
            <h2 className="text-lg sm:text-xl font-bold font-cinzel text-gold-gradient">
              {language === 'ur'
                ? 'ترتیبات، شرائط و سیکیورٹی'
                : 'Boutique Settings, Cloud Users & Website'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Shop: <strong className="text-[#DFCA95]">{isLocalOfflineSession ? 'Local Device Storage' : shopId}</strong> • Proprietor{' '}
            {settings.ownerName || 'RANA ASIM'} • Status:{' '}
            <span className="uppercase">{isLocalOfflineSession ? 'local offline' : syncStatus}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedSuccess && (
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/40">
              <CheckCircle className="w-4 h-4" />
              <span>Settings Saved!</span>
            </div>
          )}
          <button
            type="button"
            onClick={lockApp}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C5A85C]/40 bg-[#C5A85C]/10 text-[#DFCA95] text-xs font-semibold hover:bg-[#C5A85C]/20 transition cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-[#C5A85C]" />
            <span>Lock App Now</span>
          </button>
        </div>
      </div>

      {/* CLOUD AUTO-SYNC ON / OFF (this device) */}
      {isOwner && !isLocalOfflineSession && accountStatus === 'active' && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 w-9 h-9 shrink-0 rounded-xl flex items-center justify-center border ${
                cloudSyncEnabled
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              {cloudSyncEnabled ? <Cloud className="w-4 h-4" /> : <CloudOff className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#DFCA95]">
                Cloud Auto-Sync: {cloudSyncEnabled ? 'ON' : 'OFF'}
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5 max-w-xl">
                {cloudSyncEnabled
                  ? 'Every change uploads to the cloud instantly and your other devices update live.'
                  : `Sync is paused on this device. Keep working normally — changes stay on this device${
                      pendingCloudChanges > 0 ? ` (${pendingCloudChanges} waiting to upload)` : ''
                    } and upload when you turn sync back ON. Other devices will not see them until then.`}
              </p>
              {cloudSyncMsg && <p className="text-xs text-rose-300 mt-1.5">{cloudSyncMsg}</p>}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={cloudSyncEnabled}
            aria-label="Cloud auto-sync"
            disabled={cloudSyncBusy}
            onClick={handleToggleCloudSync}
            className={`relative shrink-0 inline-flex h-7 w-14 items-center rounded-full border transition cursor-pointer disabled:opacity-60 ${
              cloudSyncEnabled ? 'bg-emerald-500/30 border-emerald-500/50' : 'bg-zinc-800 border-zinc-600'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                cloudSyncEnabled ? 'translate-x-8' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      )}

      {/* FIREBASE CLOUD STORAGE & START NEW SHOP STUDIO */}
      {isOwner && (() => {
        const isFirebaseLockActive = formData.isFirebaseConnectionLocked !== false;
        const isFirebaseConnectionOpen = !isFirebaseLockActive || firebaseGateUnlocked;
        const hasCustomFirebasePin = Boolean(formData.firebaseConnectionPinHash || settings.firebaseConnectionPinHash);

        return (
        <div className="rounded-2xl border border-[#C5A85C]/50 bg-gradient-to-br from-[#14161D] to-[#101115] p-4 sm:p-6 space-y-4 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-xl border shrink-0 ${
                !isFirebaseConnectionOpen
                  ? 'bg-[#C5A85C]/15 border-[#C5A85C]/40 text-[#DFCA95]'
                  : isLocalOfflineSession
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              }`}>
                {!isFirebaseConnectionOpen ? (
                  <Lock className="w-5 h-5" />
                ) : isLocalOfflineSession ? (
                  <CloudOff className="w-5 h-5" />
                ) : (
                  <Cloud className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                    Firebase / Firestore Cloud &amp; New Shop Connection
                  </h3>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border whitespace-nowrap shrink-0 ${
                    isLocalOfflineSession
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  }`}>
                    {isLocalOfflineSession ? 'Local Mode Only' : `Cloud Connected • ${shopId}`}
                  </span>
                  {isFirebaseLockActive && (
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border whitespace-nowrap shrink-0 ${
                      isFirebaseConnectionOpen
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}>
                      {isFirebaseConnectionOpen ? 'Gate Unlocked' : 'Password Locked'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  {!isFirebaseConnectionOpen
                    ? 'Protected by Firebase Connection Lock. Verify your Firebase password, Counter Key, or Master Code before connecting or switching cloud shops.'
                    : isLocalOfflineSession
                    ? 'You signed in locally with your Master Code / App Password. Connect Firebase & Firestore whenever you are ready to start or sync a cloud shop.'
                    : `Connected to Firestore shop "${shopId}" (${firebaseUser?.email}). You can start and connect a brand-new Cloud Shop anytime below.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isFirebaseLockActive && isFirebaseConnectionOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setFirebaseGateUnlocked(false);
                    setFirebaseLockError('');
                    setFirebasePinStatus(null);
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-900/90 text-zinc-300 hover:border-[#C5A85C]/50 hover:text-[#DFCA95] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5 text-[#C5A85C]" />
                  <span>Re-Lock Gate</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewShopStudio((v) => !v)}
                className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C5A85C]/50 bg-[#C5A85C]/15 text-[#DFCA95] hover:bg-[#C5A85C]/25 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#C5A85C]" />
                <span>
                  {!isFirebaseConnectionOpen
                    ? 'Unlock Firebase Connection'
                    : showNewShopStudio
                    ? 'Hide Shop Setup'
                    : isLocalOfflineSession
                    ? 'Connect Firebase Now'
                    : 'Start New Cloud Shop'}
                </span>
              </button>
            </div>
          </div>

          {!isFirebaseConnectionOpen ? (
            <div className="p-4 sm:p-5 rounded-xl border border-[#C5A85C]/30 bg-[#16171B] space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#C5A85C] shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-[#DFCA95]">
                    Firebase Connection Security Gate Active
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {hasCustomFirebasePin
                      ? 'Enter your custom Firebase Connection Password, Owner Master Security Code, or an active Counter Access Key to unlock cloud setup.'
                      : 'Enter your Owner Master Security Code or an active Counter Access Key to unlock Firebase & New Cloud Shop setup.'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleVerifyFirebaseLock} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <input
                    type={showFirebaseLockPwd ? 'text' : 'password'}
                    value={firebaseLockInput}
                    onChange={(e) => setFirebaseLockInput(e.target.value)}
                    placeholder={
                      hasCustomFirebasePin
                        ? 'Enter Firebase Password or Master Code...'
                        : 'Enter Master Security Code or App Password...'
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 pr-9 py-2.5 text-xs text-white font-mono focus:border-[#C5A85C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFirebaseLockPwd((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {showFirebaseLockPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={verifyingFirebaseLock || !firebaseLockInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black text-xs font-bold hover:brightness-110 transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{verifyingFirebaseLock ? 'Verifying...' : 'Unlock Connection'}</span>
                </button>
              </form>

              {firebaseLockError && (
                <p className="text-[11px] text-rose-400 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{firebaseLockError}</span>
                </p>
              )}
            </div>
          ) : (
            <>
              {cloudConnectSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>{cloudConnectSuccess}</span>
                </div>
              )}

              {cloudConnectError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{cloudConnectError}</span>
                  </div>
                  {(cloudConnectError.includes('unauthorized-domain') ||
                    cloudConnectError.includes('not authorized in Firebase Authentication')) &&
                    liveHostname && (
                      <div className="ml-6 p-2.5 rounded-lg bg-black/40 border border-amber-500/35 text-amber-200 space-y-2 text-[11px]">
                        <p className="leading-relaxed">
                          Add this live domain under <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>:
                        </p>
                        <div className="flex items-center gap-1.5">
                          <code className="flex-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-[#F1D78A] font-mono truncate">
                            {liveHostname}
                          </code>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(liveHostname);
                                setCopiedLiveDomain(true);
                                setTimeout(() => setCopiedLiveDomain(false), 2500);
                              } catch {
                                // ignore
                              }
                            }}
                            className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedLiveDomain ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedLiveDomain ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <a
                          href={firebaseAuthSettingsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[#DFCA95] hover:underline font-bold"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open Firebase Authorized Domains Settings</span>
                        </a>
                      </div>
                    )}
                  {cloudConnectNeedsHint && (
                    <p className="text-[11px] text-amber-300 pl-6">
                      Tip: Click <strong>Connect with Google Account</strong> below, or enable Email/Password inside Firebase Console → Authentication → Sign-in method.
                    </p>
                  )}
                </div>
              )}

              {showNewShopStudio && (
                <div className="space-y-4 text-xs pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">New Shop / Boutique Name *</label>
                  <input
                    type="text"
                    value={newCloudShopName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewCloudShopName(val);
                      if (!shopIdManuallyEdited) {
                        setNewCloudShopId(toSlug(val));
                      }
                    }}
                    placeholder="e.g. BOUTIQUE RSP LAHORE"
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] px-3 py-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Unique Cloud Shop ID *</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCloudShopId}
                      onChange={(e) => {
                        setShopIdManuallyEdited(true);
                        setNewCloudShopId(toSlug(e.target.value));
                      }}
                      placeholder="boutique-rsp-branch-2"
                      className="flex-1 min-w-0 rounded-xl border border-zinc-700 bg-[#17181D] px-3 py-2.5 text-[#DFCA95] font-mono focus:border-[#C5A85C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateUniqueShopId}
                      className="px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-900 hover:border-[#C5A85C] text-zinc-200 font-semibold cursor-pointer shrink-0"
                    >
                      Unique ID
                    </button>
                  </div>
                </div>
              </div>

              {/* Data Mode Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label
                  className={`p-3 rounded-xl border cursor-pointer transition ${
                    newShopDataMode === 'migrate_local'
                      ? 'border-[#C5A85C] bg-[#C5A85C]/12'
                      : 'border-zinc-800 bg-[#16171B]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-white">
                    <input
                      type="radio"
                      checked={newShopDataMode === 'migrate_local'}
                      onChange={() => setNewShopDataMode('migrate_local')}
                      className="text-[#C5A85C]"
                    />
                    <span>Upload Current App Data to Firestore</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 pl-5">
                    Saves all current dresses, photos, customers, bookings &amp; settings into this Firestore shop.
                  </p>
                </label>

                <label
                  className={`p-3 rounded-xl border cursor-pointer transition ${
                    newShopDataMode === 'fresh_shop'
                      ? 'border-[#C5A85C] bg-[#C5A85C]/12'
                      : 'border-zinc-800 bg-[#16171B]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-white">
                    <input
                      type="radio"
                      checked={newShopDataMode === 'fresh_shop'}
                      onChange={() => setNewShopDataMode('fresh_shop')}
                      className="text-[#C5A85C]"
                    />
                    <span>Start Fresh Empty Shop</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 pl-5">
                    Creates a clean brand-new shop in Firestore with empty bookings, sales &amp; inventory.
                  </p>
                </label>
              </div>

              {/* Migration / Connection Progress */}
              {cloudShopProgress && (
                <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#16171B] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#DFCA95]">{cloudShopProgress.phase}</span>
                    <span className="font-mono text-white font-bold">
                      {cloudShopProgress.completed} / {cloudShopProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#C5A85C] to-emerald-400 transition-all duration-300"
                      style={{
                        width: `${
                          cloudShopProgress.total > 0
                            ? Math.min(100, Math.round((cloudShopProgress.completed / cloudShopProgress.total) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Connection Actions */}
              {firebaseUser ? (
                <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[11px] text-emerald-200">
                    Signed in as <strong>{firebaseUser.email}</strong>. Ready to create &amp; connect shop{' '}
                    <code className="text-white">{newCloudShopId}</code>.
                  </p>
                  <button
                    type="button"
                    disabled={connectingCloudShop}
                    onClick={() => handleConnectNewCloudShop('existing_session')}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold hover:brightness-110 cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shrink-0"
                  >
                    {connectingCloudShop ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />}
                    <span>{connectingCloudShop ? 'Creating & Syncing Shop...' : 'Start & Connect Cloud Shop'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    disabled={connectingCloudShop}
                    onClick={() => handleConnectNewCloudShop('google')}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-[#C5A85C] via-[#D4AF37] to-[#9E823E] text-black font-extrabold text-xs uppercase tracking-wider hover:brightness-110 transition shadow-lg cursor-pointer flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {connectingCloudShop ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                    <span>{connectingCloudShop ? 'Connecting Firebase...' : 'Connect Firebase with Google Account & Start Shop'}</span>
                  </button>

                  <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#16171B] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="font-bold text-zinc-300 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-[#C5A85C]" />
                        <span>Or Connect Using Firebase Email &amp; Password</span>
                      </span>
                      <div className="flex gap-1 p-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setCloudAuthMode('email_create')}
                          className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                            cloudAuthMode === 'email_create' ? 'bg-[#C5A85C] text-black' : 'text-zinc-400'
                          }`}
                        >
                          New Account
                        </button>
                        <button
                          type="button"
                          onClick={() => setCloudAuthMode('email_signin')}
                          className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                            cloudAuthMode === 'email_signin' ? 'bg-[#C5A85C] text-black' : 'text-zinc-400'
                          }`}
                        >
                          Existing Account
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="email"
                        value={cloudAuthEmail}
                        onChange={(e) => setCloudAuthEmail(e.target.value)}
                        placeholder="Owner Email Address..."
                        className="sm:col-span-5 rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                      />
                      <div className="sm:col-span-4 relative">
                        <input
                          type={showCloudAuthPwd ? 'text' : 'password'}
                          value={cloudAuthPassword}
                          onChange={(e) => setCloudAuthPassword(e.target.value)}
                          placeholder="Password (min 6 chars)"
                          className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 pr-8 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCloudAuthPwd((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {showCloudAuthPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={connectingCloudShop}
                        onClick={() => handleConnectNewCloudShop(cloudAuthMode)}
                        className="sm:col-span-3 py-2 px-3 rounded-xl border border-[#C5A85C]/50 bg-[#C5A85C]/15 text-[#DFCA95] hover:bg-[#C5A85C]/25 font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Connect &amp; Start</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Firebase Connection Security Lock Settings */}
              <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#16171B] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-[#DFCA95] font-cinzel flex items-center gap-1.5 text-xs">
                      <ShieldCheck className="w-4 h-4 text-[#C5A85C]" />
                      <span>Firebase Connection Password &amp; Lock Protection</span>
                    </h4>
                    <p className="text-[11px] text-zinc-400">
                      Set a dedicated password for connecting or switching Firebase shops, or keep using your Owner Master Security Lock.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleFirebaseLock(!isFirebaseLockActive)}
                    className={`px-3.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer shrink-0 ${
                      isFirebaseLockActive
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                        : 'bg-zinc-800 text-zinc-300 border border-zinc-700 hover:text-white'
                    }`}
                  >
                    {isFirebaseLockActive ? '✓ Firebase Lock: ON' : 'Firebase Lock: OFF'}
                  </button>
                </div>

                {firebasePinStatus && (
                  <p className="text-[11px] text-emerald-300 font-medium">{firebasePinStatus}</p>
                )}

                <form onSubmit={handleSaveFirebasePin} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="password"
                    value={newFirebasePin}
                    onChange={(e) => setNewFirebasePin(e.target.value)}
                    placeholder={
                      hasCustomFirebasePin
                        ? 'Update custom Firebase password (min 4 chars)...'
                        : 'Set custom Firebase connection password (min 4 chars)...'
                    }
                    className="sm:col-span-6 rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-xs text-white font-mono focus:border-[#C5A85C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-3 py-2 px-3 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold hover:brightness-110 transition cursor-pointer"
                  >
                    {hasCustomFirebasePin ? 'Update Password' : 'Set Password'}
                  </button>
                  {hasCustomFirebasePin && (
                    <button
                      type="button"
                      onClick={handleClearFirebaseCustomPin}
                      className="sm:col-span-3 py-2 px-3 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-rose-300 hover:border-rose-500/40 font-semibold cursor-pointer"
                    >
                      Clear Custom Key
                    </button>
                  )}
                </form>
              </div>
            </div>
          )}
            </>
          )}
        </div>
        );
      })()}

      {/* Main Boutique Settings Form */}
      <form onSubmit={handleSubmit} className="space-y-6 text-xs">
        {/* 1. Boutique Identity & Owner */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111216] p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 pb-2 border-b border-zinc-800">
            <Store className="w-4 h-4 text-[#C5A85C]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
              1. Boutique Identity &amp; Shop Owner
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Business / Store Name</label>
              <input
                type="text"
                required
                value={formData.businessName}
                onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
              <p className="text-[10px] text-zinc-400 mt-1">
                Also updates your website name, browser tab title, and printed invoice headers.
              </p>
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#C5A85C]" />
                <span>Shop Owner / Proprietor Name *</span>
              </label>
              <input
                type="text"
                required
                value={formData.ownerName || 'RANA ASIM'}
                onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                placeholder="RANA ASIM"
                className="w-full rounded-xl border border-[#C5A85C]/40 bg-[#17181D] p-2.5 text-[#DFCA95] font-bold focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-zinc-400 mb-1 font-bold">Brand Tagline</label>
              <input
                type="text"
                value={formData.tagline}
                onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <label className="block text-zinc-400 font-bold">
                Boutique Logo (Cloud Storage Upload or URL)
              </label>
              <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#C5A85C]/50 bg-[#C5A85C]/10 text-[#DFCA95] font-semibold hover:bg-[#C5A85C]/20 transition cursor-pointer shrink-0">
                  <Upload className="w-4 h-4 text-[#C5A85C]" />
                  <span>{logoUploading ? 'Uploading...' : 'Upload Logo from Gallery / PC'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoFileUpload}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  value={formData.logoUrl}
                  onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value })}
                  placeholder="Or paste logo image URL (https://...)"
                  className="flex-1 rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none min-w-0"
                />
              </div>

              {logoErrorMsg && (
                <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                  {logoErrorMsg}
                </p>
              )}

              {formData.logoUrl && (
                <div className="flex items-center gap-3 pt-1">
                  <CloudImage
                    src={formData.logoUrl}
                    alt="Boutique Logo Preview"
                    className="w-12 h-12 rounded-full object-cover border border-[#C5A85C]"
                  />
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, logoUrl: '' })}
                    className="text-rose-400 hover:underline text-[11px] cursor-pointer"
                  >
                    Remove Custom Logo
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 2. Contact & Location Details */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111216] p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 pb-2 border-b border-zinc-800">
            <Phone className="w-4 h-4 text-[#C5A85C]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
              2. Contact Numbers &amp; Showroom Location
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Showroom Landline / Phone</label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">
                Official WhatsApp Number (With Country Code)
              </label>
              <input
                type="text"
                required
                value={formData.whatsapp}
                onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                placeholder="923001234567"
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-zinc-400 mb-1 font-bold">Physical Showroom Address</label>
              <input
                type="text"
                required
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 3. Currency, Timezone & Booking Financial Policies */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111216] p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex items-center gap-2 pb-2 border-b border-zinc-800">
            <DollarSign className="w-4 h-4 text-[#C5A85C]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
              3. Financial Rules, Timezone &amp; Language
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Default Currency</label>
              <input
                type="text"
                disabled
                value={formData.currency}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-zinc-400"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Business Timezone</label>
              <input
                type="text"
                disabled
                value={formData.timezone}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 text-zinc-400"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Default Advance %</label>
              <input
                type="number"
                min="10"
                max="100"
                value={formData.defaultAdvancePercent}
                onChange={(e) =>
                  setFormData({ ...formData, defaultAdvancePercent: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white font-bold"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">
                Late Return Penalty (PKR per Day — Default 0)
              </label>
              <input
                type="number"
                min={0}
                value={formData.lateFeePerDay}
                onChange={(e) =>
                  setFormData({ ...formData, lateFeePerDay: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-amber-300 font-bold"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Interface Language</label>
              <select
                value={formData.language}
                onChange={(e) => {
                  const l = e.target.value as 'en' | 'ur';
                  setFormData({ ...formData, language: l });
                  setLanguage(l);
                }}
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
              >
                <option value="en">English (Default)</option>
                <option value="ur">اردو (Urdu with full RTL)</option>
              </select>
            </div>
          </div>
        </div>

        {/* 4. Bill Print Shraits & Invoice Paper Size */}
        <div className="rounded-2xl border border-[#C5A85C]/40 bg-[#111216] p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#C5A85C]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                4. Bill Print Shraits / Invoice Terms (شرائط و ضوابط)
              </h3>
            </div>
            <button
              type="button"
              onClick={insertUrduShraitsSample}
              className="px-2.5 py-1 rounded-lg border border-[#C5A85C]/40 bg-[#C5A85C]/10 text-[#DFCA95] text-[11px] hover:bg-[#C5A85C]/20 transition cursor-pointer self-start"
            >
              + Add Urdu Shraits Sample
            </button>
          </div>

          <div className="p-4 rounded-xl border border-[#C5A85C]/30 bg-[#17181D] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <label className="text-[#DFCA95] font-bold flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5 text-[#C5A85C]" />
                <span>Invoice &amp; Bill Paper Size</span>
              </label>
              <span className="text-[10px] text-zinc-400">
                Applies automatically to Print, Save PDF &amp; WhatsApp PDF
              </span>
            </div>

            <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                { value: 'a4' as InvoicePaperSize, title: 'A4 Full Page', dims: '210 × 297 mm', desc: 'Pakistan standard sheet' },
                { value: 'letter' as InvoicePaperSize, title: 'Standard (Letter)', dims: '8.5 × 11 in', desc: 'Office printer paper' },
                { value: 'a5' as InvoicePaperSize, title: 'A5 Half-Sheet', dims: '148 × 210 mm', desc: 'Compact half-page bill' },
                { value: 'thermal_80mm' as InvoicePaperSize, title: '80mm Thermal POS', dims: '80 mm roll', desc: 'Counter thermal receipt' },
              ].map((opt) => {
                const isSelected = (formData.invoicePaperSize || 'a4') === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({ ...prev, invoicePaperSize: opt.value }));
                      void updateSettings({ invoicePaperSize: opt.value });
                    }}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-[#C5A85C] bg-[#C5A85C]/15 shadow-sm'
                        : 'border-zinc-700/80 bg-[#111216] hover:border-zinc-500'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`font-bold text-xs ${isSelected ? 'text-[#F1D78A]' : 'text-white'}`}>
                        {opt.title}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#C5A85C] shrink-0" />}
                    </div>
                    <p className="text-[10px] font-mono text-[#C5A85C] mt-0.5">{opt.dims}</p>
                    <p className="text-[10px] text-zinc-400 mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[#DFCA95] mb-1.5 font-bold">
              Bill Print Shraits (Printed on Every Bill / Invoice)
            </label>
            <textarea
              rows={5}
              dir="auto"
              value={formData.billShraits || ''}
              onChange={(e) => setFormData({ ...formData, billShraits: e.target.value })}
              placeholder="Write your custom Shraits (شرائط) here..."
              className="w-full rounded-xl border border-[#C5A85C]/40 bg-[#17181D] p-3.5 text-white leading-relaxed focus:border-[#C5A85C] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Internal Rental Guidelines</label>
              <textarea
                rows={3}
                value={formData.rentalTerms}
                onChange={(e) => setFormData({ ...formData, rentalTerms: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-3 text-white resize-none"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Security Deposit Escrow Policy</label>
              <textarea
                rows={3}
                value={formData.securityPolicy}
                onChange={(e) => setFormData({ ...formData, securityPolicy: e.target.value })}
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-3 text-white resize-none"
              />
            </div>
          </div>
        </div>

        {/* 5. Social Media Links & QR Codes on Bills */}
        <div className="rounded-2xl border border-[#C5A85C]/40 bg-[#111216] p-4 sm:p-6 space-y-5 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#C5A85C]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                5. Social Media Accounts &amp; Bill QR Codes
              </h3>
            </div>
            <label className="flex items-center gap-2 text-xs text-emerald-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={formData.socialLinks.showSocialQrOnBill !== false}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    socialLinks: { ...formData.socialLinks, showSocialQrOnBill: e.target.checked },
                  })
                }
                className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
              />
              <span>Print QR Codes on All Bills &amp; Invoices</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { key: 'instagram', label: 'Instagram Link', placeholder: 'https://instagram.com/boutiquersp' },
              { key: 'facebook', label: 'Facebook Page Link', placeholder: 'https://facebook.com/boutiquersp' },
              { key: 'tiktok', label: 'TikTok Profile Link', placeholder: 'https://tiktok.com/@boutiquersp' },
              { key: 'youtube', label: 'YouTube Channel Link', placeholder: 'https://youtube.com/@boutiquersp' },
              { key: 'website', label: 'Official Website URL', placeholder: 'https://boutiquersp.pk' },
              { key: 'googleMaps', label: 'Google Maps Location URL', placeholder: 'https://maps.google.com/?q=...' },
            ].map((fld) => (
              <div key={fld.key}>
                <label className="block text-zinc-400 mb-1 font-bold">{fld.label}</label>
                <input
                  type="url"
                  value={(formData.socialLinks[fld.key as keyof typeof formData.socialLinks] as string) || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      socialLinks: { ...formData.socialLinks, [fld.key]: e.target.value },
                    })
                  }
                  placeholder={fld.placeholder}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(formData.socialLinks.showWhatsappQrOnBill)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    socialLinks: { ...formData.socialLinks, showWhatsappQrOnBill: e.target.checked },
                  })
                }
                className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
              />
              <span>Auto-generate Direct WhatsApp Chat QR Code on Invoices</span>
            </label>
          </div>

          <div className="p-4 rounded-xl border border-zinc-800 bg-[#16171B] space-y-3">
            <p className="text-[11px] font-bold uppercase text-[#DFCA95] font-cinzel flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>Additional Custom QR Links</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={customQrLabel}
                onChange={(e) => setCustomQrLabel(e.target.value)}
                placeholder="Label (e.g. Lookbook)"
                className="sm:col-span-4 rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
              />
              <input
                type="url"
                value={customQrUrl}
                onChange={(e) => setCustomQrUrl(e.target.value)}
                placeholder="URL (https://...)"
                className="sm:col-span-6 rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomQrLink}
                className="sm:col-span-2 rounded-xl bg-zinc-800 border border-[#C5A85C]/40 text-[#DFCA95] font-bold px-3 py-2 hover:bg-[#C5A85C]/20 transition cursor-pointer flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {(formData.socialLinks.customQrLinks || []).length > 0 && (
              <div className="space-y-1.5 pt-1">
                {(formData.socialLinks.customQrLinks || []).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3 py-2 rounded-lg border border-zinc-800 bg-[#111216]"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-white mr-2">{item.label}:</span>
                      <span className="text-zinc-400 truncate text-[11px]">{item.url}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomQrLink(item.id)}
                      className="text-zinc-400 hover:text-rose-400 p-1 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {previewQrList.length > 0 && (
            <div className="p-4 rounded-xl border border-zinc-800 bg-black/40 space-y-2.5">
              <p className="text-[11px] font-bold uppercase text-zinc-400 font-cinzel">
                Live Bill QR Preview ({previewQrList.length} Active QR Codes)
              </p>
              <div className="flex flex-wrap gap-3">
                {previewQrList.map((qr, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col items-center p-2.5 rounded-xl border border-zinc-800 bg-[#17181D]"
                  >
                    <QRCodeImage value={qr.url} size={64} />
                    <span className="mt-1.5 text-[10px] font-bold text-[#DFCA95] uppercase font-cinzel">
                      {qr.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 6. Showroom Payment Accounts */}
        <div className="rounded-2xl border border-zinc-800 bg-[#111216] p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#C5A85C]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                6. Showroom Payment Accounts (Bank / Raast / EasyPaisa / JazzCash)
              </h3>
            </div>
            <label className="flex items-center gap-2 text-xs text-emerald-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(formData.bankDetails.showBankOnBill)}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    bankDetails: { ...formData.bankDetails, showBankOnBill: e.target.checked },
                  })
                }
                className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
              />
              <span>Print Bank &amp; Mobile Accounts on Bills</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Bank Name</label>
              <input
                type="text"
                value={formData.bankDetails.bankName || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    bankDetails: { ...formData.bankDetails, bankName: e.target.value },
                  })
                }
                placeholder="e.g. Meezan Bank"
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Account Title</label>
              <input
                type="text"
                value={formData.bankDetails.accountTitle || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    bankDetails: { ...formData.bankDetails, accountTitle: e.target.value },
                  })
                }
                placeholder="RANA ASIM / BOUTIQUE RSP"
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">Account Number</label>
              <input
                type="text"
                value={formData.bankDetails.accountNumber || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    bankDetails: { ...formData.bankDetails, accountNumber: e.target.value },
                  })
                }
                placeholder="0284-0105..."
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white font-mono focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">IBAN / Raast ID</label>
              <input
                type="text"
                value={formData.bankDetails.iban || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    bankDetails: { ...formData.bankDetails, iban: e.target.value },
                  })
                }
                placeholder="PK36MEZN000..."
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white font-mono focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">EasyPaisa Number</label>
              <input
                type="text"
                value={formData.bankDetails.easypaisaNumber || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    bankDetails: { ...formData.bankDetails, easypaisaNumber: e.target.value },
                  })
                }
                placeholder="0300-1234567"
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-emerald-300 font-mono focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-zinc-400 mb-1 font-bold">JazzCash Number</label>
              <input
                type="text"
                value={formData.bankDetails.jazzcashNumber || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    bankDetails: { ...formData.bankDetails, jazzcashNumber: e.target.value },
                  })
                }
                placeholder="0300-1234567"
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-amber-300 font-mono focus:border-[#C5A85C] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 7. 3D Atelier Animation & Categories Connection */}
        <div className="rounded-2xl border border-[#C5A85C]/45 bg-[#111216] p-4 sm:p-6 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-[#C5A85C] shrink-0" />
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                  7. 3D Couture Animation &amp; Categories Connection
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Connect your Boutique Categories so the 3D Atelier displays real category silhouettes, silk colors, and category dresses.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShow3DPreviewModal(true)}
              className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C5A85C]/50 bg-[#C5A85C]/15 text-[#DFCA95] hover:bg-[#C5A85C]/25 text-xs font-bold cursor-pointer shrink-0"
            >
              <Box className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>Preview Categories in 3D</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-2 text-zinc-200 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={formData.showcase3D.enabled !== false}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    showcase3D: { ...formData.showcase3D, enabled: e.target.checked },
                  })
                }
                className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
              />
              <span>Enable 3D Couture Animation (Dashboard &amp; Storefront)</span>
            </label>

            <label className="inline-flex items-center gap-2 text-emerald-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={formData.showcase3D.connectAllCategories !== false}
                onChange={(e) => {
                  const connectAll = e.target.checked;
                  setFormData({
                    ...formData,
                    showcase3D: {
                      ...formData.showcase3D,
                      connectAllCategories: connectAll,
                      connectedCategories: connectAll
                        ? categories.map((c) => c.name)
                        : formData.showcase3D.connectedCategories?.length
                        ? formData.showcase3D.connectedCategories
                        : categories.map((c) => c.name),
                    },
                  });
                }}
                className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
              />
              <span>Auto-Connect All Boutique Categories</span>
            </label>

            <label className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.showcase3D.autoCycleDresses !== false}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    showcase3D: { ...formData.showcase3D, autoCycleDresses: e.target.checked },
                  })
                }
                className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
              />
              <span>Auto-Rotate Category Dresses in 3D</span>
            </label>

            <label className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.showcase3D.showPricesIn3D !== false}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    showcase3D: { ...formData.showcase3D, showPricesIn3D: e.target.checked },
                  })
                }
                className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
              />
              <span>Show Dress Prices in 3D Studio</span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-zinc-300 flex items-center gap-1.5">
                <Tags className="w-3.5 h-3.5 text-[#C5A85C]" />
                <span>
                  Connected Categories for 3D Animation (
                  {formData.showcase3D.connectAllCategories !== false
                    ? `${categories.length} / ${categories.length} All Linked`
                    : `${(formData.showcase3D.connectedCategories || []).length} / ${categories.length} Selected`}
                  )
                </span>
              </span>
              {formData.showcase3D.connectAllCategories !== false && (
                <button
                  type="button"
                  onClick={() =>
                    setFormData({
                      ...formData,
                      showcase3D: {
                        ...formData.showcase3D,
                        connectAllCategories: false,
                        connectedCategories: categories.map((c) => c.name),
                      },
                    })
                  }
                  className="text-[11px] text-[#DFCA95] hover:underline cursor-pointer"
                >
                  Select Specific Categories
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {categories.map((cat) => {
                const catCount = products.filter(
                  (p) => (p.category || '').toLowerCase() === cat.name.toLowerCase()
                ).length;
                const isConnected =
                  formData.showcase3D.connectAllCategories !== false ||
                  (formData.showcase3D.connectedCategories || []).includes(cat.name);

                return (
                  <label
                    key={cat.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition cursor-pointer ${
                      isConnected
                        ? 'border-[#C5A85C]/60 bg-[#C5A85C]/10 text-white'
                        : 'border-zinc-800 bg-[#17181D] text-zinc-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isConnected}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const currentList =
                            formData.showcase3D.connectAllCategories !== false
                              ? categories.map((c) => c.name)
                              : formData.showcase3D.connectedCategories || [];
                          const nextList = checked
                            ? Array.from(new Set([...currentList, cat.name]))
                            : currentList.filter((name) => name !== cat.name);
                          setFormData({
                            ...formData,
                            showcase3D: {
                              ...formData.showcase3D,
                              connectAllCategories: false,
                              connectedCategories: nextList,
                            },
                          });
                        }}
                        className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
                      />
                      <span className="font-bold text-[11px] truncate">{cat.name}</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#DFCA95] shrink-0">
                      {catCount} dress{catCount === 1 ? '' : 'es'}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <label className="block text-zinc-400 mb-1 font-bold">
                Default Featured Category in 3D
              </label>
              <select
                value={formData.showcase3D.defaultCategory || categories[0]?.name || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    showcase3D: { ...formData.showcase3D, defaultCategory: e.target.value },
                  })
                }
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-zinc-400 mb-1 font-bold">
                Dress Auto-Cycle Speed (Seconds)
              </label>
              <input
                type="number"
                min={3}
                max={30}
                value={formData.showcase3D.cycleIntervalSeconds ?? 6}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    showcase3D: {
                      ...formData.showcase3D,
                      cycleIntervalSeconds: Math.max(3, Math.min(30, Number(e.target.value) || 6)),
                    },
                  })
                }
                className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 8. Public Website Integration & 1-Click Publish */}
        {hasPermission('canManageWebsite') && (
          <div className="rounded-2xl border border-[#C5A85C]/45 bg-[#111216] p-4 sm:p-6 space-y-4 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#C5A85C]" />
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                    8. Website Integration &amp; 1-Click Whole App Data Publish
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Manage your live public <strong>{formData.businessName || 'BOUTIQUE RSP'}</strong> showroom website directly from App Settings — website title &amp; 3D categories stay synced with your store name.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onOpenWebsitePreview && (
                  <button
                    type="button"
                    onClick={onOpenWebsitePreview}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#C5A85C] text-xs font-semibold cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#C5A85C]" />
                    <span>Preview Website</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handlePublishWebsiteNow}
                  disabled={publishingWebsite}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black text-xs font-bold hover:brightness-110 cursor-pointer disabled:opacity-60"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>
                    {publishingWebsite ? 'Publishing...' : 'Publish Whole App Data to Website'}
                  </span>
                </button>
              </div>
            </div>

            {websiteNotice && (
              <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>{websiteNotice}</span>
              </div>
            )}

            {websiteError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{websiteError}</span>
              </div>
            )}

            {/* Shareable Public URL */}
            <div className="p-3 rounded-xl border border-zinc-800 bg-[#16171B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">
                  Shareable Customer Website Link
                </p>
                <p className="text-xs font-mono text-[#DFCA95] truncate">{publicWebsiteUrl}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(publicWebsiteUrl);
                  setCopiedPublicUrl(true);
                  setTimeout(() => setCopiedPublicUrl(false), 2500);
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C5A85C]/40 bg-[#C5A85C]/10 text-[#DFCA95] text-xs font-bold cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedPublicUrl ? 'Copied!' : 'Copy Link'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Hero Headline</label>
                <input
                  type="text"
                  value={formData.websiteConfig.headline}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: { ...formData.websiteConfig, headline: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Hero Subheadline</label>
                <input
                  type="text"
                  value={formData.websiteConfig.subheadline}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: { ...formData.websiteConfig, subheadline: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">
                  Announcement Top Banner (Optional)
                </label>
                <input
                  type="text"
                  value={formData.websiteConfig.announcementBanner || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: {
                        ...formData.websiteConfig,
                        announcementBanner: e.target.value,
                      },
                    })
                  }
                  placeholder="e.g. New Bridal 2026 Collection Now Available — Visit Showroom"
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">
                  External Website Webhook URL (Optional)
                </label>
                <input
                  type="url"
                  value={formData.websiteConfig.webhookUrl || ''}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: { ...formData.websiteConfig, webhookUrl: e.target.value },
                    })
                  }
                  placeholder="https://your-custom-site.com/api/sync"
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1 text-xs">
              <label className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.websiteConfig.enabled}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: { ...formData.websiteConfig, enabled: e.target.checked },
                    })
                  }
                  className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
                />
                <span>Public Website Live</span>
              </label>

              <label className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.websiteConfig.showPrices}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: { ...formData.websiteConfig, showPrices: e.target.checked },
                    })
                  }
                  className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
                />
                <span>Show Rental &amp; Sale Prices</span>
              </label>

              <label className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.websiteConfig.showAvailabilityBadge}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: {
                        ...formData.websiteConfig,
                        showAvailabilityBadge: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
                />
                <span>Show Availability Status</span>
              </label>

              <label className="inline-flex items-center gap-2 text-emerald-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.websiteConfig.autoSyncOnChange}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      websiteConfig: {
                        ...formData.websiteConfig,
                        autoSyncOnChange: e.target.checked,
                      },
                    })
                  }
                  className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
                />
                <span>Auto-Sync Catalog Changes</span>
              </label>
            </div>
          </div>
        )}

        {/* Save General Settings Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] px-6 py-3 text-xs font-bold text-black shadow-xl hover:brightness-110 active:scale-95 transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Save Boutique Settings, Website &amp; QR Links</span>
          </button>
        </div>
      </form>

      {/* 9. PROTECTED MASTER SECURITY VAULT: APP LOCK + CLOUD USER REGISTRATION */}
      <div className="rounded-2xl border border-[#C5A85C]/50 bg-[#101115] p-4 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            {masterToken ? (
              <Unlock className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <Lock className="w-5 h-5 text-[#C5A85C] shrink-0" />
            )}
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel">
                9. Security Lock, Counter Keys &amp; Multi-User Account Management
              </h3>
              <p className="text-[11px] text-zinc-400">
                {masterToken
                  ? 'Master Security Gate unlocked (backend-verified session token active for 10 min).'
                  : 'Protected by backend verification. Verify Master Security Lock to manage Counter Keys & Cloud User Accounts.'}
              </p>
            </div>
          </div>

          {masterToken && (
            <button
              type="button"
              onClick={() => setMasterToken(null)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-xs text-zinc-300 hover:text-white cursor-pointer self-start sm:self-auto"
            >
              <Lock className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>Re-Lock Vault</span>
            </button>
          )}
        </div>

        {!masterToken ? (
          <form onSubmit={handleVerifyMasterLock} className="max-w-md mx-auto py-4 space-y-3 text-center">
            <div className="w-12 h-12 rounded-full border border-[#C5A85C]/40 bg-black mx-auto flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-[#C5A85C]" />
            </div>
            <p className="text-xs text-zinc-300">
              Enter your Master Security Lock code to unlock App Lock Keys &amp; User Account Registration.
            </p>

            {lockPinError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{lockPinError}</span>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="password"
                value={lockPinInput}
                onChange={(e) => setLockPinInput(e.target.value)}
                placeholder="Enter Master Security Code..."
                className="flex-1 rounded-xl border border-zinc-700 bg-[#17181D] px-3.5 py-2.5 text-xs text-white text-center tracking-widest font-mono focus:border-[#C5A85C] focus:outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={verifyingMaster}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold text-xs hover:brightness-110 transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                {verifyingMaster ? 'Verifying...' : 'Verify'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-6 text-xs">
            {/* App Lock Master Toggle */}
            <div className="p-4 rounded-xl border border-zinc-800 bg-[#16171B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h4 className="font-bold text-sm text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#C5A85C]" />
                  <span>Quick Counter Screen Lock (App Lock)</span>
                </h4>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Lock counter device quickly between clients without signing out your cloud session.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleAppLock(!settings.isAppLocked)}
                  className={`px-4 py-2 rounded-xl font-bold transition cursor-pointer ${
                    settings.isAppLocked
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                      : 'bg-zinc-800 text-zinc-300 border border-zinc-700 hover:text-white'
                  }`}
                >
                  {settings.isAppLocked ? '✓ Auto-Lock: ON' : 'Auto-Lock: OFF'}
                </button>

                <button
                  type="button"
                  onClick={lockApp}
                  className="px-3.5 py-2 rounded-xl bg-[#C5A85C] text-black font-bold hover:brightness-110 transition cursor-pointer flex items-center gap-1.5"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Lock Now</span>
                </button>
              </div>
            </div>

            {/* Counter Access Keys */}
            <div className="p-4 rounded-xl border border-zinc-800 bg-[#16171B] space-y-4">
              <div>
                <h4 className="font-bold text-sm text-[#DFCA95] font-cinzel">
                  Counter Unlock PINs ({settings.appPasswords?.length || 0} Active)
                </h4>
              </div>

              <form onSubmit={handleAddPassword} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    value={newPwdLabel}
                    onChange={(e) => setNewPwdLabel(e.target.value)}
                    placeholder="Label (e.g. Counter 1 Tablet)"
                    className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4">
                  <input
                    type="password"
                    required
                    value={newPwdCode}
                    onChange={(e) => setNewPwdCode(e.target.value)}
                    placeholder="New Counter PIN *"
                    className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-xs text-white font-mono focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold flex items-center justify-center gap-1.5 hover:brightness-110 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Key</span>
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {(settings.appPasswords || []).map((pwd) => (
                  <div
                    key={pwd.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-[#111216]"
                  >
                    <div className="flex items-center gap-3">
                      <KeyRound className="w-4 h-4 text-[#C5A85C]" />
                      <div>
                        <p className="font-semibold text-white">{pwd.label}</p>
                        <p className="text-[11px] font-mono text-[#DFCA95] tracking-widest">
                          ••••••••
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPasswordToDelete({ id: pwd.id, label: pwd.label })}
                      className="p-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* MULTI-USER CLOUD REGISTRATION & PERMISSIONS (OWNER ONLY) */}
            {isOwner && (
              <div className="p-4 sm:p-5 rounded-xl border border-[#C5A85C]/40 bg-[#131419] space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#C5A85C]" />
                    <div>
                      <h4 className="font-bold text-sm text-[#DFCA95] font-cinzel uppercase">
                        Cloud User Registration &amp; Role Permissions
                      </h4>
                      <p className="text-[11px] text-zinc-400">
                        Create real Firebase Auth accounts for Owners, Managers &amp; Staff with granular module permissions.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[#DFCA95]">
                      Total Users: {staffMembers.length}
                    </span>
                  </div>
                </div>

                {adminHealth.checked && !adminHealth.adminConfigured && (
                  <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200 text-[11px] space-y-1">
                    <p className="font-bold text-amber-300">
                      Server Admin Credentials Not Attached Yet
                    </p>
                    <p>
                      Multi-user team creation requires either <code className="text-white">FIREBASE_SERVICE_ACCOUNT_JSON</code> set on your backend server OR deploying the included <code className="text-white">/functions</code> Cloud Function and setting <code className="text-white">VITE_CLOUD_FUNCTIONS_BASE_URL</code>.
                    </p>
                  </div>
                )}

                {staffStatusMsg && (
                  <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 shrink-0" />
                    <span>{staffStatusMsg}</span>
                  </div>
                )}

                {staffErrorMsg && (
                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{staffErrorMsg}</span>
                  </div>
                )}

                {/* Register New Cloud User Form */}
                <form
                  onSubmit={handleRegisterCloudUser}
                  className="p-4 rounded-xl border border-zinc-800 bg-[#17181E] space-y-4"
                >
                  <div className="flex items-center gap-2 text-[#DFCA95] font-bold uppercase font-cinzel text-[11px]">
                    <UserPlus className="w-4 h-4 text-[#C5A85C]" />
                    <span>Register New Authenticated Team Account</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-zinc-400 mb-1">Full Name *</label>
                      <input
                        type="text"
                        required
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="e.g. Bilal Hassan"
                        className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-zinc-400 mb-1">Login Email *</label>
                      <input
                        type="email"
                        required
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="staff@boutiquersp.pk"
                        className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-zinc-400 mb-1">Initial Password *</label>
                      <div className="relative">
                        <input
                          type={showNewUserPwd ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={newUserPassword}
                          onChange={(e) => setNewUserPassword(e.target.value)}
                          placeholder="Min 6 characters"
                          className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 pr-9 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewUserPwd((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                        >
                          {showNewUserPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-zinc-400 mb-1">Assigned Role *</label>
                      <select
                        value={newUserRole}
                        onChange={(e) => {
                          const r = e.target.value as UserRole;
                          setNewUserRole(r);
                          setNewUserFlags(DEFAULT_ROLE_PERMISSION_PRESETS[r]);
                        }}
                        className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none cursor-pointer"
                      >
                        <option value="staff">Staff Member</option>
                        <option value="manager">Manager</option>
                        <option value="owner">Co-Owner / Partner</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-zinc-400 mb-1">Job Title</label>
                      <input
                        type="text"
                        value={newUserTitle}
                        onChange={(e) => setNewUserTitle(e.target.value)}
                        placeholder="e.g. Senior Bridal Consultant"
                        className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-zinc-400 mb-1">Phone Number</label>
                      <input
                        type="text"
                        value={newUserPhone}
                        onChange={(e) => setNewUserPhone(e.target.value)}
                        placeholder="0300-1234567"
                        className="w-full rounded-xl border border-zinc-700 bg-[#111216] px-3 py-2 text-white focus:border-[#C5A85C] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Granular Permission Checkboxes */}
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
                      Custom Permission Matrix
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {PERMISSION_LABELS.map((perm) => (
                        <label
                          key={perm.key}
                          className="flex items-center gap-2 p-2 rounded-lg border border-zinc-800 bg-[#111216] cursor-pointer text-zinc-200"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(newUserFlags[perm.key])}
                            disabled={newUserRole === 'owner'}
                            onChange={(e) =>
                              setNewUserFlags((prev) => ({ ...prev, [perm.key]: e.target.checked }))
                            }
                            className="rounded border-zinc-600 text-[#C5A85C] focus:ring-[#C5A85C]"
                          />
                          <span className="text-[11px]">{perm.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingUser}
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{creatingUser ? 'Registering User...' : 'Register Cloud User'}</span>
                    </button>
                  </div>
                </form>

                {/* Registered Users List */}
                <div className="space-y-3">
                  {staffMembers.map((member) => {
                    const isEditing = editingStaffUid === member.uid;
                    const isCurrent = currentUser.uid === member.uid;
                    const isDeactivated = member.status === 'deactivated';

                    return (
                      <div
                        key={member.uid}
                        className={`rounded-xl border p-4 transition ${
                          isDeactivated
                            ? 'border-rose-500/35 bg-rose-950/10 opacity-80'
                            : isCurrent
                            ? 'border-[#C5A85C]/60 bg-[#C5A85C]/5'
                            : 'border-zinc-800 bg-[#16171B]'
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
                              <span className="font-bold text-[#DFCA95] font-cinzel uppercase">
                                Editing User: {member.email}
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingStaffUid(null)}
                                className="text-zinc-400 hover:text-white cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">Full Name</label>
                                <input
                                  type="text"
                                  value={editStaffForm.name}
                                  onChange={(e) =>
                                    setEditStaffForm({ ...editStaffForm, name: e.target.value })
                                  }
                                  className="w-full rounded-lg border border-zinc-700 bg-[#111216] px-3 py-1.5 text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">Role</label>
                                <select
                                  value={editStaffForm.role}
                                  disabled={isCurrent}
                                  onChange={(e) => {
                                    const r = e.target.value as UserRole;
                                    setEditStaffForm({
                                      ...editStaffForm,
                                      role: r,
                                      permissionFlags: DEFAULT_ROLE_PERMISSION_PRESETS[r],
                                    });
                                  }}
                                  className="w-full rounded-lg border border-zinc-700 bg-[#111216] px-3 py-1.5 text-white disabled:opacity-60"
                                >
                                  <option value="owner">Owner</option>
                                  <option value="manager">Manager</option>
                                  <option value="staff">Staff</option>
                                </select>
                              </div>

                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">Job Title</label>
                                <input
                                  type="text"
                                  value={editStaffForm.title}
                                  onChange={(e) =>
                                    setEditStaffForm({ ...editStaffForm, title: e.target.value })
                                  }
                                  className="w-full rounded-lg border border-zinc-700 bg-[#111216] px-3 py-1.5 text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">Phone</label>
                                <input
                                  type="text"
                                  value={editStaffForm.phone}
                                  onChange={(e) =>
                                    setEditStaffForm({ ...editStaffForm, phone: e.target.value })
                                  }
                                  className="w-full rounded-lg border border-zinc-700 bg-[#111216] px-3 py-1.5 text-white"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {PERMISSION_LABELS.map((perm) => (
                                <label
                                  key={perm.key}
                                  className="flex items-center gap-2 p-1.5 rounded bg-[#111216] border border-zinc-800 cursor-pointer text-zinc-300"
                                >
                                  <input
                                    type="checkbox"
                                    checked={Boolean(editStaffForm.permissionFlags[perm.key])}
                                    disabled={editStaffForm.role === 'owner'}
                                    onChange={(e) =>
                                      setEditStaffForm((prev) => ({
                                        ...prev,
                                        permissionFlags: {
                                          ...prev.permissionFlags,
                                          [perm.key]: e.target.checked,
                                        },
                                      }))
                                    }
                                  />
                                  <span className="text-[11px]">{perm.label}</span>
                                </label>
                              ))}
                            </div>

                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingStaffUid(null)}
                                className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingUserEdit}
                                onClick={() => handleSaveStaffEdit(member.uid)}
                                className="px-4 py-1.5 rounded-lg bg-[#C5A85C] text-black font-bold cursor-pointer disabled:opacity-60"
                              >
                                {savingUserEdit ? 'Saving...' : 'Save User'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {member.role === 'owner' && (
                                  <Crown className="w-4 h-4 text-[#C5A85C] shrink-0" />
                                )}
                                <span className="font-bold text-sm text-white font-cinzel">
                                  {member.name}
                                </span>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border border-[#C5A85C]/40 bg-[#C5A85C]/15 text-[#DFCA95]">
                                  {member.role}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                    isDeactivated
                                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                  }`}
                                >
                                  {isDeactivated ? 'DEACTIVATED' : 'ACTIVE'}
                                </span>
                                {isCurrent && (
                                  <span className="text-[10px] text-emerald-400 font-semibold">
                                    (You)
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-zinc-300 truncate">
                                {member.email} {member.phone ? `• ${member.phone}` : ''}
                              </p>
                              <p className="text-[10px] text-zinc-500">
                                Created:{' '}
                                {member.createdAt
                                  ? new Date(member.createdAt).toLocaleDateString('en-GB')
                                  : 'N/A'}
                                {member.permissions ? ` • ${member.permissions}` : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditStaffMember(member)}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#C5A85C] text-[11px] font-semibold cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-[#C5A85C]" />
                                <span>Edit</span>
                              </button>

                              {!isCurrent && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserStatus(member)}
                                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                      isDeactivated
                                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                        : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                    }`}
                                  >
                                    <Power className="w-3.5 h-3.5" />
                                    <span>{isDeactivated ? 'Activate' : 'Deactivate'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setStaffToDelete(member)}
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 text-[11px] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Remove</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 9. CLOUD MIGRATION, AUTOMATED CLOUD SNAPSHOTS, JSON BACKUPS & CSV EXPORTS */}
      <div className="rounded-2xl border border-[#C5A85C]/40 bg-[#111216] p-4 sm:p-6 space-y-5 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#C5A85C]" />
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel">
                9. Cloud Sync, Migration, Cloud Snapshots &amp; CSV Exports
              </h3>
              <p className="text-[11px] text-zinc-400">
                {lastSyncedAt
                  ? `Last cloud sync: ${new Date(lastSyncedAt).toLocaleString()}`
                  : 'Create instant cloud snapshots, migrate legacy local data, or download JSON/Excel archives.'}
              </p>
            </div>
          </div>

          {onOpenMigrationWizard && isOwner && (
            <button
              type="button"
              onClick={() => {
                const locked = formData.isFirebaseConnectionLocked !== false && !firebaseGateUnlocked;
                if (locked) {
                  setBackupError('Unlock the Firebase Connection Lock at the top of Settings before launching Cloud Migration.');
                  return;
                }
                setBackupError(null);
                onOpenMigrationWizard();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C5A85C]/40 bg-[#C5A85C]/10 text-[#DFCA95] hover:bg-[#C5A85C]/20 text-xs font-bold cursor-pointer self-start sm:self-auto"
            >
              <CloudUpload className="w-4 h-4" />
              <span>Local-to-Cloud Migration Wizard</span>
            </button>
          )}
        </div>

        {backupMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{backupMessage}</span>
          </div>
        )}

        {backupError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{backupError}</span>
          </div>
        )}

        {/* Cloud Backup Snapshots */}
        {isOwner && isCloudSession && (
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#16171B] space-y-3 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-[#DFCA95] font-cinzel uppercase text-[11px]">
                  Firebase Cloud Snapshots ({cloudBackups.length} Saved)
                </h4>
                <p className="text-[11px] text-zinc-400">
                  Save and restore point-in-time cloud snapshots synchronized across all Owner devices.
                </p>
              </div>
              <button
                type="button"
                disabled={creatingCloudBackup}
                onClick={handleCreateCloudBackup}
                className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#C5A85C] text-black font-bold hover:brightness-110 cursor-pointer disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${creatingCloudBackup ? 'animate-spin' : ''}`} />
                <span>{creatingCloudBackup ? 'Saving...' : 'Save Cloud Snapshot'}</span>
              </button>
            </div>

            {cloudBackups.length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {cloudBackups.slice(0, 8).map((bkp) => (
                  <div
                    key={bkp.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg border border-zinc-800 bg-[#111216]"
                  >
                    <div>
                      <p className="font-bold text-white">
                        {new Date(bkp.createdAt).toLocaleString()} • By {bkp.createdBy}
                      </p>
                      <p className="text-[10px] text-zinc-400">
                        {bkp.counts?.products || 0} dresses • {bkp.counts?.bookings || 0} bookings •{' '}
                        {bkp.counts?.customers || 0} clients • {bkp.counts?.sales || 0} sales
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingCloudRestoreId(bkp.id)}
                      className="px-3 py-1 rounded-lg border border-zinc-700 bg-zinc-900 text-[#DFCA95] hover:border-[#C5A85C] text-[11px] font-bold cursor-pointer self-start sm:self-auto"
                    >
                      Restore Snapshot
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#16171B] space-y-3">
            <h4 className="font-bold text-[#DFCA95] font-cinzel uppercase text-[11px]">
              Full JSON File Backup &amp; Restore
            </h4>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold hover:brightness-110 transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Backup (.json)</span>
              </button>

              <label className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#C5A85C] hover:text-white font-semibold transition cursor-pointer">
                <Upload className="w-4 h-4 text-[#C5A85C]" />
                <span>Restore JSON File</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleSelectBackupFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-zinc-800 bg-[#16171B] space-y-3">
            <h4 className="font-bold text-[#DFCA95] font-cinzel uppercase text-[11px] flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-[#C5A85C]" />
              <span>Export Excel / CSV Spreadsheets</span>
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => exportCsv('inventory')}
                className="px-3 py-2 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#C5A85C] hover:text-[#DFCA95] transition cursor-pointer text-left"
              >
                Inventory ({products.length})
              </button>
              <button
                type="button"
                onClick={() => exportCsv('bookings')}
                className="px-3 py-2 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#C5A85C] hover:text-[#DFCA95] transition cursor-pointer text-left"
              >
                Bookings ({bookings.length})
              </button>
              <button
                type="button"
                onClick={() => exportCsv('sales')}
                className="px-3 py-2 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#C5A85C] hover:text-[#DFCA95] transition cursor-pointer text-left"
              >
                Sales ({sales.length})
              </button>
              <button
                type="button"
                onClick={() => exportCsv('customers')}
                className="px-3 py-2 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#C5A85C] hover:text-[#DFCA95] transition cursor-pointer text-left"
              >
                Clients ({customers.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 10: Complete User Manual (PDF) */}
      <div className="rounded-2xl border border-[#C5A85C]/40 bg-gradient-to-br from-[#17181D] to-[#111216] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#C5A85C]/15 border border-[#C5A85C]/30 text-[#C5A85C]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold font-cinzel uppercase tracking-wider text-[#DFCA95]">
                10. Complete User Manual &amp; Operations Handbook (PDF)
              </h3>
              <p className="text-xs text-zinc-400">
                Download a complete, printable {MANUAL_SECTIONS.length}-section operations manual covering cloud login, multi-user sync, website publishing, labels, bookings &amp; returns.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              downloadUserManualPdf(settings.businessName, settings.ownerName);
              setBackupError(null);
              setBackupMessage('User Manual PDF generated and downloaded successfully.');
              setTimeout(() => setBackupMessage(null), 4000);
            }}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black text-xs font-bold hover:brightness-110 transition shadow-lg cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download User Manual (PDF)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] text-zinc-300">
          {MANUAL_SECTIONS.map((sec, idx) => (
            <div key={idx} className="px-3 py-2 rounded-lg bg-[#14151A] border border-zinc-800/80 truncate">
              {sec.title}
            </div>
          ))}
        </div>
      </div>

      {/* Confirm Restore Local JSON Backup */}
      <ConfirmDialog
        isOpen={Boolean(pendingBackupData)}
        title="Restore Full Boutique Backup"
        itemName="BOUTIQUE RSP Database Snapshot"
        message="Restoring this backup will sync its records to your cloud shop. Continue?"
        confirmLabel="Restore Backup"
        onCancel={() => setPendingBackupData(null)}
        onConfirm={() => {
          if (pendingBackupData) {
            const res = importBoutiqueBackup(pendingBackupData);
            setPendingBackupData(null);
            if (res.success) {
              setBackupError(null);
              setBackupMessage('Boutique database restored and synced to cloud!');
              setTimeout(() => setBackupMessage(null), 5000);
            } else {
              setBackupError(res.error || 'Backup restore failed.');
            }
          }
        }}
      />

      {/* Confirm Restore Cloud Snapshot */}
      <ConfirmDialog
        isOpen={Boolean(pendingCloudRestoreId)}
        title="Restore Cloud Snapshot"
        itemName="Firebase Cloud Backup Snapshot"
        message="Restoring this cloud snapshot will overwrite matching inventory, bookings, sales & clients across all devices. Continue?"
        confirmLabel="Restore Cloud Snapshot"
        onCancel={() => setPendingCloudRestoreId(null)}
        onConfirm={async () => {
          if (pendingCloudRestoreId) {
            const res = await restoreCloudBackup(pendingCloudRestoreId);
            setPendingCloudRestoreId(null);
            if (res.success) {
              setBackupError(null);
              setBackupMessage('Cloud snapshot restored successfully!');
            } else {
              setBackupError(res.error || 'Cloud restore failed.');
            }
          }
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(staffToDelete)}
        title="Remove User Access"
        itemName={staffToDelete ? `${staffToDelete.name} (${staffToDelete.email})` : ''}
        message="This will permanently revoke their login access and delete their user account from BOUTIQUE RSP."
        confirmLabel="Remove Access"
        onCancel={() => setStaffToDelete(null)}
        onConfirm={confirmDeleteStaffMember}
      />

      <ConfirmDialog
        isOpen={Boolean(passwordToDelete)}
        title="Remove Counter Key"
        itemName={passwordToDelete?.label}
        message="Delete this counter screen unlock key?"
        confirmLabel="Delete Key"
        onCancel={() => setPasswordToDelete(null)}
        onConfirm={async () => {
          if (passwordToDelete) {
            await removeAppPassword(passwordToDelete.id);
            setPasswordToDelete(null);
          }
        }}
      />

      <Couture3DModal
        isOpen={show3DPreviewModal}
        onClose={() => setShow3DPreviewModal(false)}
        businessName={formData.businessName || settings.businessName || 'BOUTIQUE RSP'}
        categories={categories}
        products={products}
        showcase3D={formData.showcase3D}
        formatPKR={formatPKR}
      />
    </div>
  );
};
