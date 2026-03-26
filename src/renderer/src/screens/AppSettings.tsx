import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store';
import { api } from '../utils/api';
import { LogOut, Lock } from 'lucide-react';

type SettingsTab = 'profile' | 'inventory' | 'users' | 'system' | 'printer' | 'receipt';

interface ComPort {
  path: string;
  manufacturer?: string;
  serialNumber?: string;
}

const AppSettings: React.FC = () => {
  const navigate = useNavigate();
  const authStore = useAuthStore();
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Store Profile
  const [storeName, setStoreName] = useState('');
  const [storePhone, setStorePhone] = useState('');
  const [storeLocation, setStoreLocation] = useState('');

  // Global Inventory Rules
  const [defaultLowStockKg, setDefaultLowStockKg] = useState('100');

  // User Management
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');

  // System Settings
  const [thermalPrintingEnabled, setThermalPrintingEnabled] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Printer Settings
  const [ports, setPorts] = useState<ComPort[]>([]);
  const [selectedPort, setSelectedPort] = useState('');
  const [loadingPorts, setLoadingPorts] = useState(false);
  const [testingPrinter, setTestingPrinter] = useState(false);

  // Receipt Settings
  const [receiptStoreName, setReceiptStoreName] = useState('');
  const [receiptStorePhone, setReceiptStorePhone] = useState('');
  const [receiptFooterMessage, setReceiptFooterMessage] = useState('');

  useEffect(() => {
    loadAllSettings();
  }, []);

  const loadAllSettings = async () => {
    try {
      // Load profile settings
      const nameRes = await api.invoke('config:get', 'shop_name');
      const phoneRes = await api.invoke('config:get', 'shop_phone');
      const locationRes = await api.invoke('config:get', 'shop_location');
      const lowStockRes = await api.invoke('config:get', 'global_low_stock_kg');
      const thermalRes = await api.invoke('config:get', 'thermal_printing_enabled');
      const printerPortRes = await api.invoke('config:get', 'printer_port');
      const receiptStoreNameRes = await api.invoke('config:get', 'receipt_store_name');
      const receiptStorePhoneRes = await api.invoke('config:get', 'receipt_store_phone');
      const receiptFooterRes = await api.invoke('config:get', 'receipt_footer_message');

      if (nameRes.success && nameRes.value) setStoreName(nameRes.value);
      if (phoneRes.success && phoneRes.value) setStorePhone(phoneRes.value);
      if (locationRes.success && locationRes.value) setStoreLocation(locationRes.value);
      if (lowStockRes.success && lowStockRes.value) setDefaultLowStockKg(lowStockRes.value);
      if (thermalRes.success && thermalRes.value) setThermalPrintingEnabled(thermalRes.value === '1');
      if (printerPortRes.success && printerPortRes.value) setSelectedPort(printerPortRes.value);
      if (receiptStoreNameRes.success && receiptStoreNameRes.value) setReceiptStoreName(receiptStoreNameRes.value);
      if (receiptStorePhoneRes.success && receiptStorePhoneRes.value) setReceiptStorePhone(receiptStorePhoneRes.value);
      if (receiptFooterRes.success && receiptFooterRes.value) setReceiptFooterMessage(receiptFooterRes.value);
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  };

  // ===== STORE PROFILE =====
  const handleSaveProfile = async () => {
    setError('');
    setSuccess('');

    try {
      const nameRes = await api.invoke('config:set', { key: 'shop_name', value: storeName });
      const phoneRes = await api.invoke('config:set', { key: 'shop_phone', value: storePhone });
      const locationRes = await api.invoke('config:set', { key: 'shop_location', value: storeLocation });

      if (nameRes.success && phoneRes.success && locationRes.success) {
        setSuccess('Store profile saved successfully');
      } else {
        setError('Failed to save some profile settings');
      }
    } catch (err) {
      setError('Error: ' + String(err));
    }
  };

  // ===== INVENTORY RULES =====
  const handleSaveInventoryRules = async () => {
    setError('');
    setSuccess('');

    const lowStockNum = parseFloat(defaultLowStockKg);
    if (!Number.isFinite(lowStockNum) || lowStockNum <= 0) {
      setError('Low stock threshold must be a positive number');
      return;
    }

    try {
      const res = await api.invoke('config:set', {
        key: 'global_low_stock_kg',
        value: lowStockNum.toString()
      });

      if (res.success) {
        setSuccess('Inventory rules saved successfully');
      } else {
        setError('Failed to save inventory rules');
      }
    } catch (err) {
      setError('Error: ' + String(err));
    }
  };

  // ===== USER MANAGEMENT =====
  const handleChangePassword = async () => {
    setError('');
    setSuccess('');

    if (!currentPassword || !newPassword || !newPasswordConfirm) {
      setError('All password fields are required');
      return;
    }

    if (newPassword !== newPasswordConfirm) {
      setError('New passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    try {
      // Verify current password
      const verifyRes = await api.invoke('auth:verifyPassword', {
        password: currentPassword
      });

      if (!verifyRes.success) {
        setError('Current password is incorrect');
        return;
      }

      // Change password
      const changeRes = await api.invoke('auth:changePassword', {
        currentPassword,
        newPassword
      });

      if (changeRes.success) {
        setSuccess('Password changed successfully');
        setCurrentPassword('');
        setNewPassword('');
        setNewPasswordConfirm('');
      } else {
        setError(changeRes.error || 'Failed to change password');
      }
    } catch (err) {
      setError('Error: ' + String(err));
    }
  };

  const handleLogOut = () => {
    if (window.confirm('Are you sure you want to log out?')) {
      authStore.clear();
      navigate('/lock');
    }
  };

  // ===== SYSTEM SETTINGS =====
  const handleToggleThermalPrinting = async () => {
    setError('');
    try {
      const newValue = !thermalPrintingEnabled ? '1' : '0';
      const res = await api.invoke('config:set', {
        key: 'thermal_printing_enabled',
        value: newValue
      });

      if (res.success) {
        setThermalPrintingEnabled(!thermalPrintingEnabled);
        setSuccess(`Thermal printing ${!thermalPrintingEnabled ? 'enabled' : 'disabled'}`);
      } else {
        setError('Failed to update thermal printing setting');
      }
    } catch (err) {
      setError('Error: ' + String(err));
    }
  };

  const handleExportDatabase = async () => {
    setExporting(true);
    setError('');
    try {
      const response = await api.invoke('database:exportCsv');
      if (response.success) {
        setSuccess('Database exported successfully. File saved to your downloads folder.');
      } else {
        setError(response.error || 'Failed to export database');
      }
    } catch (err) {
      setError('Error exporting database: ' + String(err));
    } finally {
      setExporting(false);
    }
  };

  // ===== PRINTER SETTINGS =====
  const handleDetectPrinter = async () => {
    setLoadingPorts(true);
    setError('');
    try {
      const response = await api.invoke('printer:detectPorts');
      if (response.success) {
        setPorts(response.data || []);
      } else {
        setError('Failed to detect ports');
      }
    } catch (err) {
      setError('Error detecting ports: ' + String(err));
    } finally {
      setLoadingPorts(false);
    }
  };

  const handleTestPrinter = async () => {
    setError('');
    if (!selectedPort) {
      setError('Select a COM port first');
      return;
    }

    setTestingPrinter(true);
    try {
      const response = await api.invoke('printer:test', { portPath: selectedPort });
      if (response.success) {
        // Save selected port
        await api.invoke('config:set', { key: 'printer_port', value: selectedPort });
        setSuccess('Test print sent successfully');
      } else {
        setError(response.error || 'Test print failed');
      }
    } catch (err) {
      setError('Error: ' + String(err));
    } finally {
      setTestingPrinter(false);
    }
  };

  // ===== RECEIPT SETTINGS =====
  const handleSaveReceiptSettings = async () => {
    setError('');
    setSuccess('');

    try {
      await Promise.all([
        api.invoke('config:set', { key: 'receipt_store_name', value: receiptStoreName }),
        api.invoke('config:set', { key: 'receipt_store_phone', value: receiptStorePhone }),
        api.invoke('config:set', { key: 'receipt_footer_message', value: receiptFooterMessage })
      ]);
      setSuccess('Receipt settings saved successfully');
    } catch (err) {
      setError('Error: ' + String(err));
    }
  };

  const handleTestReceiptPrint = async () => {
    setError('');
    const savedPort = await api.invoke('config:get', 'printer_port');
    if (!savedPort || !savedPort.value) {
      setError('No printer port configured. Please configure a printer first.');
      return;
    }

    try {
      // Create a test receipt
      const testReceipt = {
        shopName: receiptStoreName || 'Duka POS',
        shopPhone: receiptStorePhone,
        saleId: 'TEST-' + Date.now(),
        saleTime: Date.now(),
        cashierLabel: 'DEMO',
        items: [
          {
            name: 'Test Item 1',
            quantityKg: 5.5,
            unitPriceKes: 1200,
            subtotalKes: 6600,
            priceMode: 'retail'
          },
          {
            name: 'Test Item 2 - Long Name for Testing',
            quantityKg: 10,
            unitPriceKes: 1500,
            subtotalKes: 15000,
            priceMode: 'retail'
          }
        ],
        totalKes: 21600,
        cashPaidKes: 22000,
        mpesaPaidKes: 0,
        creditAmountKes: 0,
        changeGivenKes: 400
      };

      const response = await api.invoke('printer:print', {
        receiptData: testReceipt,
        comPort: savedPort.value,
        receiptSettings: {
          storeName: receiptStoreName || 'Duka POS',
          storePhone: receiptStorePhone,
          footerMessage: receiptFooterMessage || 'Thank you for your business!'
        }
      });

      if (response.success) {
        setSuccess('Test receipt sent to printer');
      } else {
        setError(response.error || 'Failed to send test receipt');
      }
    } catch (err) {
      setError('Error: ' + String(err));
    }
  };

  // Determine current user role label
  const userRole = authStore.role === 'owner' ? 'Store Owner (Admin)' : 'Cashier';

  return (
    <div className="flex-1 overflow-auto bg-slate-50 dark:bg-slate-950">
      {/* Tabs */}
      <div className="sticky top-0 z-40 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex overflow-x-auto scrollbar-hide">
          {[
            { id: 'profile', label: '🏪 Store Profile', icon: 'Store' },
            { id: 'inventory', label: '📦 Inventory Rules', icon: 'Inventory' },
            { id: 'users', label: '👤 User Management', icon: 'Users' },
            { id: 'system', label: '⚙️ System & Hardware', icon: 'System' },
            { id: 'printer', label: '🖨 Printer', icon: 'Printer' },
            { id: 'receipt', label: '📋 Receipt Settings', icon: 'Receipt' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as SettingsTab)}
              className={`px-6 py-4 border-b-2 font-semibold transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-b-emerald-500 text-emerald-600'
                  : 'border-b-transparent text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-8 pb-4">
        <div className="max-w-2xl">
          {error && (
            <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg border border-red-200 dark:border-red-800">
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 p-4 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 rounded-lg border border-emerald-200 dark:border-emerald-800">
              {success}
            </div>
          )}

          {/* Store Profile Tab */}
          {activeTab === 'profile' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">Store Profile</h2>
              <p className="text-slate-500 dark:text-slate-400 mb-6">Update your store information. These details will appear on printed receipts.</p>

              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Store Name *
                      </label>
                      <input
                        type="text"
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="e.g., Duka La Nafaka"
                        className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        value={storePhone}
                        onChange={(e) => setStorePhone(e.target.value)}
                        placeholder="e.g., +254 712 345 678"
                        className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Physical Location
                      </label>
                      <input
                        type="text"
                        value={storeLocation}
                        onChange={(e) => setStoreLocation(e.target.value)}
                        placeholder="e.g., 123 Main Street, Nairobi"
                        className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleSaveProfile}
                  className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors"
                >
                  💾 Save Profile
                </button>
              </div>
            </div>
          )}

          {/* Inventory Rules Tab */}
          {activeTab === 'inventory' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">Global Inventory Rules</h2>
              <p className="text-slate-500 dark:text-slate-400 mb-6">Define default thresholds for inventory management across all products.</p>

              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6">
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Default Low Stock Alert (kg) *
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={defaultLowStockKg}
                          onChange={(e) => setDefaultLowStockKg(e.target.value)}
                          className="flex-1 px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                        <span className="text-slate-500 dark:text-slate-400 font-medium">kg</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                        Products below this threshold will be flagged as "Low Stock"
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleSaveInventoryRules}
                  className="px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors"
                >
                  💾 Save Inventory Rules
                </button>
              </div>
            </div>
          )}

          {/* User Management Tab */}
          {activeTab === 'users' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-6">User Management</h2>

              {/* Current User Info */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6 mb-6">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4">👤 Current User</h3>
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Account Status
                    </p>
                    <p className="text-lg font-bold text-slate-800 dark:text-slate-100">Active</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide mb-1">
                      Role
                    </p>
                    <p className="text-lg font-bold text-slate-800 dark:text-slate-100">{userRole}</p>
                  </div>
                  <div className="flex gap-3 mt-6">
                    <button
                      onClick={handleLogOut}
                      className="flex items-center gap-2 px-4 py-2 bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 font-semibold rounded-lg transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                      Log Out
                    </button>
                  </div>
                </div>
              </div>

              {/* Change Password */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6 mb-6">
                <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
                  <Lock className="h-5 w-5" />
                  Change Password
                </h3>
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                      Current Password *
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                      New Password (min 6 characters) *
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                      Confirm New Password *
                    </label>
                    <input
                      type="password"
                      value={newPasswordConfirm}
                      onChange={(e) => setNewPasswordConfirm(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>

                <button
                  onClick={handleChangePassword}
                  className="mt-6 px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors"
                >
                  🔐 Change Password
                </button>
              </div>
            </div>
          )}

          {/* System & Hardware Tab */}
          {activeTab === 'system' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">System & Hardware</h2>
              <p className="text-slate-500 dark:text-slate-400 mb-6">Manage system settings and hardware integrations.</p>

              <div className="space-y-6">
                {/* Thermal Printing Toggle */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Enable Thermal Printing</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Enable thermal printer integration for receipt printing
                      </p>
                    </div>
                    <button
                      onClick={handleToggleThermalPrinting}
                      className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
                        thermalPrintingEnabled
                          ? 'bg-emerald-500'
                          : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                          thermalPrintingEnabled ? 'translate-x-7' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Database Export */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Export Entire Database</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Create a CSV backup of all database records. Useful for offline backups and data analysis.
                      </p>
                    </div>
                    <button
                      onClick={handleExportDatabase}
                      disabled={exporting}
                      className="px-6 py-3 bg-blue-500 hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-colors"
                    >
                      {exporting ? '⏳ Exporting...' : '📥 Export Database (CSV)'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Printer Tab */}
          {activeTab === 'printer' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">Printer Setup</h2>
              <p className="text-slate-500 dark:text-slate-400 mb-6">Configure thermal printer connection for receipt printing.</p>

              <div className="space-y-6">
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6">
                  <p className="text-slate-600 dark:text-slate-300 mb-4">
                    Connect an Xprinter thermal printer via USB. The system will automatically detect available COM ports.
                  </p>

                  <button
                    onClick={handleDetectPrinter}
                    disabled={loadingPorts}
                    className="w-full px-6 py-3 bg-blue-500 hover:bg-blue-600 disabled:opacity-50 text-white font-bold rounded-lg mb-6 transition-colors"
                  >
                    {loadingPorts ? '⏳ Detecting ports...' : '🔍 Detect Printer'}
                  </button>

                  {ports.length > 0 && (
                    <div className="mb-6">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-3">
                        Available Ports
                      </label>
                      <select
                        value={selectedPort}
                        onChange={(e) => setSelectedPort(e.target.value)}
                        className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                      >
                        <option value="">Select a port...</option>
                        {ports.map((port) => (
                          <option key={port.path} value={port.path}>
                            {port.path} {port.manufacturer ? `(${port.manufacturer})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedPort && (
                    <button
                      onClick={handleTestPrinter}
                      disabled={testingPrinter}
                      className="w-full px-6 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold rounded-lg mb-6 transition-colors"
                    >
                      {testingPrinter ? '⏳ Testing...' : '🖨 Test Print'}
                    </button>
                  )}

                  <div className="bg-slate-100 dark:bg-slate-800 rounded-lg p-4 text-sm text-slate-700 dark:text-slate-300">
                    <p className="font-semibold mb-2">📋 Setup Instructions:</p>
                    <ol className="list-decimal list-inside space-y-1 text-xs">
                      <li>Connect Xprinter thermal printer to USB port</li>
                      <li>Click "Detect Printer" to scan for available ports</li>
                      <li>Select the detected port from the dropdown</li>
                      <li>Click "Test Print" to verify connection</li>
                      <li>Once successful, the printer will be ready for receipts</li>
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Receipt Settings Tab */}
          {activeTab === 'receipt' && (
            <div>
              <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-2">Receipt Settings</h2>
              <p className="text-slate-500 dark:text-slate-400 mb-6">Customize the layout and content of 58mm thermal receipts.</p>

              <div className="space-y-6">
                {/* Receipt Header */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4">Receipt Header</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Store Name for Receipt
                      </label>
                      <input
                        type="text"
                        value={receiptStoreName}
                        onChange={(e) => setReceiptStoreName(e.target.value)}
                        placeholder="e.g., RUTHIES Cereals"
                        className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                        Defaults to shop name if empty • Max width: 32 characters
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-2">
                        Contact Phone
                      </label>
                      <input
                        type="tel"
                        value={receiptStorePhone}
                        onChange={(e) => setReceiptStorePhone(e.target.value)}
                        placeholder="e.g., +254 712 345 678"
                        className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Optional • Printed below store name</p>
                    </div>
                  </div>
                </div>



                {/* Receipt Footer */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6">
                  <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 mb-4">Receipt Footer Message</h3>
                  <div>
                    <textarea
                      value={receiptFooterMessage}
                      onChange={(e) => setReceiptFooterMessage(e.target.value)}
                      placeholder="e.g., Thank you for shopping with us!"
                      rows={3}
                      className="w-full px-4 py-3 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                      Optional • Centered at bottom of receipt • Max width: 32 characters
                    </p>
                  </div>
                </div>

                {/* Save Button */}
                <button
                  onClick={handleSaveReceiptSettings}
                  className="w-full px-6 py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg transition-colors"
                >
                  💾 Save Receipt Settings
                </button>

                {/* Test Print Button */}
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-6">
                  <h3 className="text-lg font-bold text-blue-900 dark:text-blue-100 mb-2">Test Receipt Print</h3>
                  <p className="text-sm text-blue-800 dark:text-blue-200 mb-4">
                    Send a sample receipt to your printer to verify formatting and settings.
                  </p>
                  <button
                    onClick={handleTestReceiptPrint}
                    className="px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white font-bold rounded-lg transition-colors"
                  >
                    📋 Print Test Receipt
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AppSettings;
