import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore, usePOSStore } from '../store';
import { api, formatKes, formatKg, generateUUID } from '../utils/api';
import SalesHeaderActions from '../components/SalesHeaderActions';

type Product = {
  id: string;
  name: string;
  category: string;
  retail_price_kes100: number;
  wholesale_price_kes100?: number | null;
  wholesale_threshold_grams?: number | null;
  kg_per_bag?: number | null;
};

type Customer = {
  id: string;
  name: string;
  phone?: string | null;
};

const POSScreen: React.FC<{ mode?: 'cashier' | 'admin' }> = ({ mode = 'cashier' }) => {
  const navigate = useNavigate();
  const posStore = usePOSStore();
  const authStore = useAuthStore();
  const isAdmin = mode === 'admin';
  const [discountInput, setDiscountInput] = useState('');
  const [discountReason, setDiscountReason] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [qtyInput, setQtyInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [lastInputMode, setLastInputMode] = useState<'qty' | 'amount' | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingQty, setEditingQty] = useState('');
  const [editingPrice, setEditingPrice] = useState('');
  const [creditMode, setCreditMode] = useState(false);
  const [creditStep, setCreditStep] = useState<'payment' | 'customer'>('payment');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [selectedCustomerBalanceKes100, setSelectedCustomerBalanceKes100] = useState<number | null>(null);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerLimit, setNewCustomerLimit] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [onlineStatus, setOnlineStatus] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerSearchTerm, setCustomerSearchTerm] = useState('');
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);
  const [showQuickExpense, setShowQuickExpense] = useState(false);
  const [quickExpense, setQuickExpense] = useState({ category: 'transport', amount: '', note: '' });
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [showRepaymentPanel, setShowRepaymentPanel] = useState(false);
  const [repaymentSearchTerm, setRepaymentSearchTerm] = useState('');
  const [repaymentCustomers, setRepaymentCustomers] = useState<Customer[]>([]);
  const [repaymentCustomerId, setRepaymentCustomerId] = useState<string | null>(null);
  const [repaymentCustomerBalanceKes100, setRepaymentCustomerBalanceKes100] = useState<number | null>(null);
  const [repaymentAmount, setRepaymentAmount] = useState('');
  const [repaymentMethod, setRepaymentMethod] = useState<'cash' | 'mpesa'>('cash');
  const [repaymentCustomerName, setRepaymentCustomerName] = useState('');
  const [repaymentCustomerPhone, setRepaymentCustomerPhone] = useState('');
  const [repaymentError, setRepaymentError] = useState('');
  const [repaymentLoading, setRepaymentLoading] = useState(false);
  const [focusedPaymentField, setFocusedPaymentField] = useState<'cash' | 'mpesa' | null>(null);
  const numpadLongPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const numpadLongPressTriggered = useRef(false);

  const activeTab = posStore.getActiveTab();
  const cartTotalKes100 = useMemo(
    () => (activeTab ? activeTab.items.reduce((sum, item) => sum + item.subtotalKes100, 0) : 0),
    [activeTab]
  );
  const discountKes100 = useMemo(() => {
    if (!isAdmin) return 0;
    const value = parseFloat(discountInput);
    if (!Number.isFinite(value) || value <= 0) return 0;
    return Math.min(cartTotalKes100, Math.round(value * 100));
  }, [discountInput, cartTotalKes100, isAdmin]);
  const finalTotalKes100 = Math.max(0, cartTotalKes100 - discountKes100);
  
  // Calculate remaining balance in real-time
  const remainingBalanceKes100 = useMemo(() => {
    if (!activeTab) return finalTotalKes100;
    return Math.max(0, finalTotalKes100 - (activeTab.paymentState.cashPaidKes100 + activeTab.paymentState.mpesaPaidKes100));
  }, [finalTotalKes100, activeTab?.paymentState.cashPaidKes100, activeTab?.paymentState.mpesaPaidKes100, activeTab]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === posStore.selectedProductId) || null,
    [products, posStore.selectedProductId]
  );

  const categories = useMemo(() => {
    const unique = new Set(products.map((p) => p.category));
    return ['All', ...Array.from(unique).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return products.filter((product) => {
      if (selectedCategory && product.category !== selectedCategory) return false;
      if (!term) return true;
      return product.name.toLowerCase().includes(term) || product.category.toLowerCase().includes(term);
    });
  }, [products, searchTerm, selectedCategory]);

  useEffect(() => {
    if (posStore.tabs.length === 0) {
      posStore.createTab();
    }
  }, [posStore.tabs.length]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const response = await api.invoke('products:getAll');
      if (!mounted) return;
      if (response.success) {
        setProducts(response.data || []);
      } else {
        setProducts([]);
        setError(response.error || 'Failed to load products');
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!showCustomerSearch || customerSearchTerm.trim().length < 2) {
      setCustomers([]);
      return;
    }
    const timer = setTimeout(async () => {
      const response = await api.invoke('customers:search', { query: customerSearchTerm.trim() });
      setCustomers(response.success ? response.data || [] : []);
    }, 300);
    return () => clearTimeout(timer);
  }, [showCustomerSearch, customerSearchTerm]);

  useEffect(() => {
    if (!showRepaymentPanel || repaymentSearchTerm.trim().length < 2) {
      setRepaymentCustomers([]);
      return;
    }
    const timer = setTimeout(async () => {
      const response = await api.invoke('customers:search', { query: repaymentSearchTerm.trim() });
      setRepaymentCustomers(response.success ? response.data || [] : []);
    }, 300);
    return () => clearTimeout(timer);
  }, [showRepaymentPanel, repaymentSearchTerm]);

  useEffect(() => {
    if (!showCheckout) {
      setCreditMode(false);
      setCreditStep('payment');
      setSelectedCustomerId(null);
      setSelectedCustomerBalanceKes100(null);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setNewCustomerLimit('');
      setDiscountInput('');
      setDiscountReason('');
    }
  }, [showCheckout]);

  const handleSelectProduct = (product: Product) => {
    setQtyInput('');
    setAmountInput('');
    setLastInputMode(null);
    setError('');
    posStore.selectProduct(product.id);
  };

  const getPriceForQuantity = (quantityGrams: number) => {
    const retailPrice = selectedProduct?.retail_price_kes100 || 0;
    const wholesalePrice = selectedProduct?.wholesale_price_kes100 || null;
    const wholesaleThreshold = selectedProduct?.wholesale_threshold_grams || null;

    if (wholesalePrice && wholesaleThreshold && quantityGrams >= wholesaleThreshold) {
      return { priceKes100: wholesalePrice, mode: 'wholesale' as const };
    }

    return { priceKes100: retailPrice, mode: 'retail' as const };
  };

  const getQuantityForAmount = (amountKes100: number) => {
    const retailPrice = selectedProduct?.retail_price_kes100 || 0;
    const wholesalePrice = selectedProduct?.wholesale_price_kes100 || null;
    const wholesaleThreshold = selectedProduct?.wholesale_threshold_grams || null;

    if (wholesalePrice && wholesaleThreshold) {
      const gramsAtWholesale = Math.round((amountKes100 / wholesalePrice) * 1000);
      if (gramsAtWholesale >= wholesaleThreshold) {
        return { quantityGrams: gramsAtWholesale, priceKes100: wholesalePrice, mode: 'wholesale' as const };
      }
    }

    const gramsAtRetail = Math.round((amountKes100 / retailPrice) * 1000);
    return { quantityGrams: gramsAtRetail, priceKes100: retailPrice, mode: 'retail' as const };
  };

  const syncAmountFromQty = (qtyKgValue: string) => {
    const qtyKg = parseFloat(qtyKgValue);
    if (selectedProduct && Number.isFinite(qtyKg) && qtyKg > 0) {
      const grams = Math.round(qtyKg * 1000);
      const derived = getPriceForQuantity(grams);
      const amountKes100 = Math.round((grams / 1000) * derived.priceKes100);
      setAmountInput((amountKes100 / 100).toFixed(2));
    } else {
      setAmountInput('');
    }
  };

  const [numpadTarget, setNumpadTarget] = useState<'qty' | 'amount'>('qty');

  const handleNumpadInput = (value: string) => {
    if (numpadTarget === 'amount') {
      setLastInputMode('amount');
      setAmountInput((prev) => {
        const next = value === '.'
          ? (prev.includes('.') ? prev : prev ? `${prev}.` : '0.')
          : `${prev}${value}`;

        const amountKes = parseFloat(next);
        if (selectedProduct && Number.isFinite(amountKes) && amountKes > 0) {
          const amountKes100 = Math.round(amountKes * 100);
          const derived = getQuantityForAmount(amountKes100);
          const qtyKg = derived.quantityGrams / 1000;
          setQtyInput(qtyKg.toFixed(2));
        } else {
          setQtyInput('');
        }

        return next;
      });
      return;
    }

    setLastInputMode('qty');
    setQtyInput((prev) => {
      const next = value === '.'
        ? (prev.includes('.') ? prev : prev ? `${prev}.` : '0.')
        : `${prev}${value}`;
      syncAmountFromQty(next);
      return next;
    });
  };

  const handleNumpadBackspace = () => {
    if (numpadTarget === 'amount') {
      setLastInputMode('amount');
      setAmountInput((prev) => {
        const next = prev.slice(0, -1);

        const amountKes = parseFloat(next || '0');
        if (selectedProduct && Number.isFinite(amountKes) && amountKes > 0) {
          const amountKes100 = Math.round(amountKes * 100);
          const derived = getQuantityForAmount(amountKes100);
          const qtyKg = derived.quantityGrams / 1000;
          setQtyInput(qtyKg.toFixed(2));
        } else {
          setQtyInput('');
        }

        return next;
      });
      return;
    }

    setLastInputMode('qty');
    setQtyInput((prev) => {
      const next = prev.slice(0, -1);
      syncAmountFromQty(next);
      return next;
    });
  };

  const handleNumpadClear = () => {
    setLastInputMode(numpadTarget);
    setQtyInput('');
    setAmountInput('');
  };

  const handleNumpadBackspacePress = () => {
    if (numpadLongPressTimer.current) {
      clearTimeout(numpadLongPressTimer.current);
    }
    numpadLongPressTriggered.current = false;
    numpadLongPressTimer.current = setTimeout(() => {
      numpadLongPressTriggered.current = true;
      handleNumpadClear();
    }, 600);
  };

  const handleNumpadBackspaceRelease = () => {
    if (numpadLongPressTimer.current) {
      clearTimeout(numpadLongPressTimer.current);
      numpadLongPressTimer.current = null;
    }
    if (!numpadLongPressTriggered.current) {
      handleNumpadBackspace();
    }
    numpadLongPressTriggered.current = false;
  };

  // ===== PAYMENT INPUT MANAGEMENT =====
  /**
   * Format numeric input: only allow digits and one decimal point
   * Returns valid number or 0
   */
  const formatNumericInput = (value: string): number => {
    if (!value || value === '') return 0;
    const cleaned = value.replace(/[^\d.]/g, '');
    const parts = cleaned.split('.');
    const numericValue = parts.length > 1 
      ? parseFloat(`${parts[0]}.${parts[1].substring(0, 2)}`)
      : parseFloat(parts[0]);
    return Number.isFinite(numericValue) && numericValue >= 0 ? numericValue : 0;
  };

  // Handle cash input change with auto-formatting
  const handleCashInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = formatNumericInput(e.target.value);
    posStore.setPaymentState({ cashPaidKes100: Math.round(val * 100) });
  };

  // Handle M-Pesa input change with auto-formatting
  const handleMpesaInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = formatNumericInput(e.target.value);
    posStore.setPaymentState({ mpesaPaidKes100: Math.round(val * 100) });
  };

  // Handle cash field focus: select all content
  const handleCashFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocusedPaymentField('cash');
    e.target.select();
  };

  // Handle M-Pesa field focus: select all content
  const handleMpesaFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setFocusedPaymentField('mpesa');
    e.target.select();
  };

  // Handle field blur: reset to 0 if empty
  const handlePaymentFieldBlur = (fieldType: 'cash' | 'mpesa', currentValue: number) => {
    setFocusedPaymentField(null);
    // Keep the value as-is; if user left it empty, it's already 0
    if (currentValue === 0) {
      return; // Already 0, nothing to do
    }
  };

  // Calculate max for cash (remaining after M-Pesa)
  const getCashMaxValue = (): number => {
    if (!activeTab) return 0;
    return Math.max(0, finalTotalKes100 - activeTab.paymentState.mpesaPaidKes100);
  };

  // Calculate max for M-Pesa (remaining after Cash)
  const getMpesaMaxValue = (): number => {
    if (!activeTab) return 0;
    return Math.max(0, finalTotalKes100 - activeTab.paymentState.cashPaidKes100);
  };

  const handleAddToCart = async () => {
    if (!selectedProduct) {
      setError('Select a product first');
      return;
    }

    const qtyKg = parseFloat(qtyInput);
    const amountKes = parseFloat(amountInput);
    const hasQty = Number.isFinite(qtyKg) && qtyKg > 0;
    const hasAmount = Number.isFinite(amountKes) && amountKes > 0;

    if (!hasQty && !hasAmount) {
      setError('Enter a valid quantity or amount');
      return;
    }

    let quantityGrams = 0;
    let priceKes100 = selectedProduct.retail_price_kes100;
    let priceMode: 'retail' | 'wholesale' | 'override' = 'retail';
    let subtotalKes100 = 0;

    const useAmount = lastInputMode === 'amount' ? hasAmount : !hasQty && hasAmount;

    if (useAmount) {
      const amountKes100 = Math.round(amountKes * 100);
      const derived = getQuantityForAmount(amountKes100);
      quantityGrams = derived.quantityGrams;
      priceKes100 = derived.priceKes100;
      priceMode = derived.mode;
      subtotalKes100 = amountKes100;
    } else {
      quantityGrams = Math.round(qtyKg * 1000);
      const derived = getPriceForQuantity(quantityGrams);
      priceKes100 = derived.priceKes100;
      priceMode = derived.mode;
      subtotalKes100 = Math.round((quantityGrams / 1000) * priceKes100);
    }

    posStore.addItemToCart({
      productId: selectedProduct.id,
      productName: selectedProduct.name,
      quantityGrams,
      unitPriceKes100: priceKes100,
      priceMode,
      subtotalKes100
    });

    setQtyInput('');
    setAmountInput('');
    setLastInputMode(null);
    setError('');
  };

  const handleQuickExpenseSave = async () => {
    setError('');
    const amount = parseFloat(quickExpense.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid expense amount');
      return;
    }
    if (!quickExpense.note.trim()) {
      setError('Add a note for this expense');
      return;
    }

    const loggedBy = authStore.role === 'owner' ? 'owner' : 'cashier';

    try {
      const response = await api.invoke('expenses:log', {
        category: quickExpense.category,
        amountKes100: Math.round(amount * 100),
        notes: quickExpense.note.trim(),
        loggedBy,
        expenseTime: Date.now()
      });

      if (!response.success) {
        setError(response.error || 'Failed to log expense');
        return;
      }

      setQuickExpense({ category: 'transport', amount: '', note: '' });
      setShowQuickExpense(false);
    } catch (err) {
      setError('Failed to log expense: ' + String(err));
    }
  };

  const handleCompletePayment = () => {
    if (!activeTab || activeTab.items.length === 0) {
      setError('Cart is empty');
      return;
    }
    setError('');
    setShowCheckout(true);
  };

  const handleSelectCustomer = async (customerId: string) => {
    setSelectedCustomerId(customerId);
    try {
      const response = await api.invoke('customers:getOne', { id: customerId });
      if (response.success) {
        setSelectedCustomerBalanceKes100(response.data.credit_balance_kes100 || 0);
      }
    } catch (err) {
      setSelectedCustomerBalanceKes100(null);
    }
  };

  const handleCreateCustomer = async () => {
    if (!newCustomerName.trim()) {
      setError('Customer name is required');
      return;
    }
    const creditLimitKes = parseFloat(newCustomerLimit);
    const creditLimitKes100 = Number.isFinite(creditLimitKes) ? Math.round(creditLimitKes * 100) : 0;
    const response = await api.invoke('customers:create', {
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim() || undefined,
      creditLimitKes100
    });

    if (!response.success) {
      setError(response.error || 'Failed to create customer');
      return;
    }

    setNewCustomerName('');
    setNewCustomerPhone('');
    setNewCustomerLimit('');
    setError('');

    if (response.data?.id) {
      await handleSelectCustomer(response.data.id);
    }
  };

  const resetRepaymentPanel = () => {
    setRepaymentSearchTerm('');
    setRepaymentCustomers([]);
    setRepaymentCustomerId(null);
    setRepaymentCustomerBalanceKes100(null);
    setRepaymentAmount('');
    setRepaymentMethod('cash');
    setRepaymentCustomerName('');
    setRepaymentCustomerPhone('');
    setRepaymentError('');
  };

  const handleSelectRepaymentCustomer = async (customerId: string) => {
    setRepaymentCustomerId(customerId);
    try {
      const response = await api.invoke('customers:getOne', { id: customerId });
      if (response.success) {
        setRepaymentCustomerBalanceKes100(response.data.credit_balance_kes100 || 0);
      }
    } catch (err) {
      setRepaymentCustomerBalanceKes100(null);
    }
  };

  const handleCreateRepaymentCustomer = async () => {
    if (!repaymentCustomerName.trim()) {
      setRepaymentError('Customer name is required');
      return;
    }

    const response = await api.invoke('customers:create', {
      name: repaymentCustomerName.trim(),
      phone: repaymentCustomerPhone.trim() || undefined,
      creditLimitKes100: 0
    });

    if (!response.success) {
      setRepaymentError(response.error || 'Failed to create customer');
      return;
    }

    setRepaymentCustomerName('');
    setRepaymentCustomerPhone('');
    setRepaymentError('');

    if (response.data?.id) {
      await handleSelectRepaymentCustomer(response.data.id);
    }
  };

  const handleRecordRepayment = async () => {
    if (!repaymentCustomerId) {
      setRepaymentError('Select or add a customer');
      return;
    }
    const amount = parseFloat(repaymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setRepaymentError('Enter a valid repayment amount');
      return;
    }

    setRepaymentLoading(true);
    setRepaymentError('');
    try {
      const response = await api.invoke('customers:repayment', {
        customerId: repaymentCustomerId,
        amountKes100: Math.round(amount * 100),
        loggedBy: isAdmin ? 'owner' : 'cashier',
        paymentMethod: repaymentMethod
      });

      if (!response.success) {
        setRepaymentError(response.error || 'Failed to record repayment');
        return;
      }

      const repaymentId = response.data?.transactionId;
      setShowRepaymentPanel(false);
      resetRepaymentPanel();

      if (repaymentId) {
        navigate(
          isAdmin
            ? `/admin/pos/repayment/complete/${repaymentId}`
            : `/pos/repayment/complete/${repaymentId}`
        );
      }
    } catch (err) {
      setRepaymentError('Failed to record repayment: ' + String(err));
    } finally {
      setRepaymentLoading(false);
    }
  };

  const startEditItem = (productId: string, quantityGrams: number, unitPriceKes100: number) => {
    setEditingItemId(productId);
    setEditingQty((quantityGrams / 1000).toFixed(2));
    setEditingPrice((unitPriceKes100 / 100).toFixed(0));
  };

  const cancelEditItem = () => {
    setEditingItemId(null);
    setEditingQty('');
    setEditingPrice('');
  };

  const saveEditItem = (productId: string) => {
    const nextQtyKg = parseFloat(editingQty);
    const nextPriceKes = parseFloat(editingPrice);
    if (!Number.isFinite(nextQtyKg) || nextQtyKg <= 0) {
      setError('Enter a valid quantity');
      return;
    }
    if (!Number.isFinite(nextPriceKes) || nextPriceKes <= 0) {
      setError('Enter a valid unit price');
      return;
    }

    const activeItem = activeTab?.items.find((item) => item.productId === productId);
    const nextPriceKes100 = Math.round(nextPriceKes * 100);
    const priceMode = activeItem && nextPriceKes100 !== activeItem.unitPriceKes100
      ? 'override'
      : activeItem?.priceMode || 'retail';

    posStore.updateItemDetails(productId, Math.round(nextQtyKg * 1000), nextPriceKes100, priceMode);
    cancelEditItem();
  };

  return (
    <div className="w-screen h-screen flex flex-col pos-shell overflow-hidden">
      {/* Tab bar - Compact */}
      {activeTab && (
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 px-3 py-1.5 flex gap-1 items-center overflow-x-auto">
          {posStore.tabs.map((tab) => (
            <div
              key={tab.id}
              className={`flex items-center gap-1 px-2 py-1 rounded text-xs border-l-2 cursor-pointer transition-colors ${
                tab.id === activeTab.id
                  ? 'bg-emerald-50 border-l-emerald-500 text-slate-800'
                  : 'bg-slate-100 border-l-slate-300 text-slate-600 hover:bg-slate-150'
              }`}
              onClick={() => posStore.switchTab(tab.id)}
            >
              <span className="font-semibold">{tab.label}</span>
              {tab.items.length > 0 && (
                <span className="bg-emerald-500 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center text-xs">
                  {tab.items.length}
                </span>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  posStore.closeTab(tab.id);
                }}
                className="text-slate-400 hover:text-red-500 text-xs"
              >
                ✕
              </button>
            </div>
          ))}

          {posStore.tabs.length < 5 && (
            <button
              onClick={() => posStore.createTab()}
              className="px-2 py-1 bg-emerald-500 text-white rounded text-xs font-bold hover:bg-emerald-600"
            >
              +
            </button>
          )}
        </div>
      )}

      {/* Sales Header Actions - Repay & Expense Buttons */}
      <SalesHeaderActions
        onRepayClick={() => setShowRepaymentPanel(true)}
        onExpenseClick={() => setShowQuickExpense(true)}
        isLoading={loading || repaymentLoading}
      />

      {/* Main 3-panel layout - Standard Retail */}
      <div className="flex flex-1 overflow-hidden gap-3 p-3 bg-slate-100 dark:bg-slate-950">
        {/* LEFT COLUMN: Product Discovery (25%) */}
        <div className="basis-1/4 min-w-0 bg-white dark:bg-slate-900 rounded shadow-sm border border-slate-200 dark:border-slate-700 flex flex-col h-full overflow-hidden">
          {/* Sticky Search + Categories */}
          <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 flex-shrink-0">
            <div className="p-2">
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-2 py-1 border border-slate-300 dark:border-slate-700 rounded text-xs focus:outline-none focus:border-emerald-500 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="p-2 border-t border-slate-100">
              <div className="flex flex-wrap gap-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat === 'All' ? null : cat)}
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      !selectedCategory && cat === 'All'
                        ? 'bg-emerald-500 text-white'
                        : selectedCategory === cat
                          ? 'bg-emerald-100 text-emerald-700 border border-emerald-300 dark:bg-emerald-900/30 dark:text-emerald-200 dark:border-emerald-700'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Products - Quick Select */}
          <div className="relative flex-1 overflow-y-auto p-2 pb-4 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
            {filteredProducts.length === 0 ? (
              <div className="text-center text-slate-400 mt-4 text-xs">
                <p>No products</p>
              </div>
            ) : (
                <div className="grid grid-cols-2 gap-2">
                {filteredProducts.map((product) => (
                  <button
                    key={product.id}
                    onClick={() => handleSelectProduct(product)}
                    title={`Retail: ${(product.retail_price_kes100 / 100).toFixed(0)} KES${product.wholesale_price_kes100 ? ` • Wholesale: ${(product.wholesale_price_kes100 / 100).toFixed(0)} KES` : ''}`}
                    className={`p-2.5 text-left border rounded-lg transition-all text-xs ${
                      posStore.selectedProductId === product.id
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 shadow-sm'
                        : 'border-slate-200 dark:border-slate-700 hover:border-emerald-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="font-extrabold text-slate-900 dark:text-slate-100 text-[13px] leading-tight tracking-tight truncate">
                      {product.name}
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase text-slate-500 dark:text-slate-400 font-medium">Retail</span>
                        <span className="text-emerald-600 font-bold text-xs">
                          {(product.retail_price_kes100 / 100).toFixed(0)} KES
                        </span>
                      </div>
                      {product.wholesale_price_kes100 && (
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] uppercase text-slate-500 dark:text-slate-400 font-medium">Wholesale</span>
                          <span className="text-amber-600 font-bold text-xs">
                            {(product.wholesale_price_kes100 / 100).toFixed(0)} KES
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-white to-transparent" />
          </div>
        </div>

        {/* CENTER COLUMN: Active Product Configuration (45%) */}
            <div className="basis-[45%] min-w-0 h-full flex flex-col">
          {selectedProduct ? (
            <>
              {/* Product Detail Card */}
                  <div className="bg-white dark:bg-slate-900 rounded shadow-sm border border-slate-200 dark:border-slate-700 h-full flex flex-col">
                <div className="flex-1 overflow-y-auto p-5 pb-4 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
                <button
                  onClick={() => {
                    posStore.deselectProduct();
                  }}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 mb-2 font-semibold"
                >
                  ← Back
                </button>

                <div className="mb-4">
                  <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{selectedProduct.name}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{selectedProduct.category.toUpperCase()}</p>
                </div>

                {/* Pricing */}
                <div className="grid grid-cols-2 gap-3 mb-5 p-3 bg-slate-50 dark:bg-slate-800 rounded">
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold mb-0.5">RETAIL</p>
                    <p className="text-lg font-bold text-emerald-600">
                      {(selectedProduct.retail_price_kes100 / 100).toFixed(0)}
                    </p>
                  </div>
                  {selectedProduct.wholesale_price_kes100 && (
                    <div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold mb-0.5">WHOLESALE</p>
                      <p className="text-lg font-bold text-amber-600">
                        {(selectedProduct.wholesale_price_kes100 / 100).toFixed(0)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Quantity Input */}
                <div className="mb-3">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">QTY (KG)</label>
                  <input
                    type="text"
                    value={qtyInput}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      setQtyInput(nextValue);
                      setLastInputMode('qty');
                      syncAmountFromQty(nextValue);
                    }}
                    onFocus={() => setNumpadTarget('qty')}
                    onClick={() => setNumpadTarget('qty')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddToCart();
                    }}
                    placeholder="0.00"
                    className="w-full px-3 py-2 border-2 border-slate-300 dark:border-slate-700 rounded text-sm font-semibold focus:outline-none focus:border-emerald-500 dark:bg-slate-900 dark:text-slate-100"
                    autoFocus
                  />
                </div>

                {/* Amount Input */}
                <div className="mb-4">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">AMOUNT (KES)</label>
                  <input
                    type="text"
                    value={amountInput}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      setAmountInput(nextValue);
                      setLastInputMode('amount');
                      const amountKes = parseFloat(nextValue);
                      if (selectedProduct && Number.isFinite(amountKes) && amountKes > 0) {
                        const amountKes100 = Math.round(amountKes * 100);
                        const derived = getQuantityForAmount(amountKes100);
                        const qtyKg = derived.quantityGrams / 1000;
                        setQtyInput(qtyKg.toFixed(2));
                      } else {
                        setQtyInput('');
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddToCart();
                    }}
                    onFocus={() => setNumpadTarget('amount')}
                    onClick={() => setNumpadTarget('amount')}
                    placeholder="0"
                    className="w-full px-3 py-2 border-2 border-slate-300 dark:border-slate-700 rounded text-sm font-semibold focus:outline-none focus:border-emerald-500 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>


                {/* Quick Quantity Buttons */}
                <div className="relative max-h-40 overflow-y-auto pr-1 pb-4 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
                  <div className="grid grid-cols-4 gap-2">
                    {[0.25, 0.5, 1, 2, 5, 10, 15, 20, 50, 90].map((qty) => (
                      <button
                        key={qty}
                        onClick={() => {
                          const nextValue = String(qty);
                          setQtyInput(nextValue);
                          setLastInputMode('qty');
                          syncAmountFromQty(nextValue);
                        }}
                        className={`py-2 rounded-lg font-semibold text-sm transition-colors ${
                          qtyInput === String(qty)
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {qty}kg
                      </button>
                    ))}
                  </div>
                  <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-white to-transparent" />
                </div>

                {/* Numpad */}
                <div className="flex-shrink-0 mt-3">
                    <div className="grid grid-cols-3 gap-2">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'].map((key) => (
                      <button
                        key={key}
                        onClick={() => handleNumpadInput(key)}
                        className="py-2.5 bg-slate-50 hover:bg-slate-200 active:scale-95 border border-slate-200 rounded-full text-sm font-semibold text-slate-700 transition dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-700"
                      >
                        {key}
                      </button>
                    ))}
                    <button
                      onMouseDown={handleNumpadBackspacePress}
                      onMouseUp={handleNumpadBackspaceRelease}
                      onMouseLeave={handleNumpadBackspaceRelease}
                      className="py-2.5 bg-slate-50 hover:bg-slate-200 active:scale-95 border border-slate-200 rounded-full text-sm font-semibold text-slate-700 transition dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      ⌫
                    </button>
                  </div>
                  <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">
                    Tap digits to enter quantity. Hold ⌫ to clear.
                  </p>
                </div>
                </div>

                <div className="flex-shrink-0 border-t border-slate-200 dark:border-slate-700 p-4 bg-white dark:bg-slate-900">
                  {error && (
                    <p className="text-red-600 text-xs mb-2 p-2 bg-red-50 rounded font-medium">{error}</p>
                  )}
                  <button
                    onClick={handleAddToCart}
                    className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg text-sm shadow-md transition-all"
                  >
                    ✓ ADD
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white rounded shadow-sm border border-slate-200 p-4 flex items-center justify-center h-96">
              <div className="text-center text-slate-400">
                <p className="text-xs font-semibold">Select a product</p>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Cart & Checkout Summary (30%) */}
        <div className="basis-[30%] min-w-0 bg-white rounded shadow-lg border border-slate-200 flex flex-col overflow-hidden">
          {activeTab ? (
            <>
              {/* Header */}
              <div className="bg-emerald-600 px-3 py-2 text-white flex-shrink-0">
                <h3 className="font-bold text-xs">💳 CART</h3>
                <p className="text-emerald-100 text-xs">
                  {activeTab.items.length} item{activeTab.items.length !== 1 ? 's' : ''}
                </p>
              </div>

              {/* Cart Items - Very Compact */}
              <div className="relative flex-1 overflow-y-auto p-2 pb-4 space-y-1 scrollbar-thin scrollbar-thumb-slate-300">
                {activeTab.items.length === 0 ? (
                  <div className="text-center text-slate-400 mt-4 text-xs">
                    <p>Empty</p>
                  </div>
                ) : (
                  activeTab.items.map((item) => (
                    <div key={item.productId} className="p-1.5 bg-slate-50 rounded border border-slate-200">
                      <div className="flex justify-between items-start mb-1">
                        <p className="font-bold text-slate-800 text-xs">{item.productName}</p>
                        <button
                          onClick={() => posStore.removeItemFromCart(item.productId)}
                          className="text-red-500 hover:text-red-700 text-xs font-bold"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="text-xs text-slate-600 mb-1">
                        {formatKg(item.quantityGrams)} × {formatKes(item.unitPriceKes100)}
                      </div>
                      <p
                        className={`text-xs font-bold ${
                          item.priceMode === 'wholesale' ? 'text-amber-600' : 'text-emerald-600'
                        }`}
                      >
                        {formatKes(item.subtotalKes100)}
                      </p>
                    </div>
                  ))
                )}
                <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-6 bg-gradient-to-t from-white to-transparent" />
              </div>

              {/* Totals Section */}
              <div className="bg-slate-100 border-t border-slate-200 p-2 flex-shrink-0">
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div>
                    <p className="text-xs text-slate-600 font-semibold">ITEMS</p>
                    <p className="text-sm font-bold text-slate-800">{activeTab.items.length}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-600 font-semibold">TOTAL</p>
                    <p className="text-sm font-bold text-emerald-600">
                      {formatKes(cartTotalKes100)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="p-2 border-t border-slate-200 space-y-1 flex-shrink-0">
                <button
                  onClick={handleCompletePayment}
                  disabled={loading || activeTab.items.length === 0}
                  className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold rounded text-xs shadow-md transition-all"
                >
                  {loading ? '⏳' : '✓'} CHECKOUT
                </button>

                <button
                  onClick={() => posStore.clearCart()}
                  className="w-full py-1 bg-slate-300 hover:bg-slate-400 text-slate-700 font-semibold rounded text-xs"
                >
                  Clear
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-slate-400">
              <p className="text-xs">No tab</p>
            </div>
          )}
        </div>
      </div>

      {/* CHECKOUT DRAWER */}
      {showCheckout && activeTab && (
        <div className="fixed inset-0 z-40">
          <div
            className="absolute inset-0 bg-black/20 backdrop-blur-sm"
            onClick={() => setShowCheckout(false)}
          />

          <div className="absolute right-0 top-0 h-full w-2/5 bg-white shadow-2xl border-l border-slate-200 flex flex-col">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex-shrink-0">
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wide">Receipt</p>
              <p className="text-xs text-slate-500 mt-1">Order details</p>
            </div>

            {/* Receipt List */}
            <div className="px-6 py-2 flex-1 overflow-y-auto pb-4 scrollbar-thin scrollbar-thumb-slate-300">
              <div className="space-y-0.5">
                {activeTab.items.map((item) => (
                  <div key={item.productId} className="flex items-center gap-2 text-[11px] text-slate-700 py-0.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-800 leading-tight">{item.productName}</p>
                      {editingItemId === item.productId ? (
                        <div className="mt-1 flex items-center gap-1">
                          <input
                            type="text"
                            value={editingQty}
                            onChange={(e) => setEditingQty(e.target.value)}
                            className="w-14 px-2 py-0.5 border border-slate-300 rounded text-[11px] font-semibold focus:outline-none focus:border-emerald-500"
                          />
                          <span className="text-[10px] text-slate-500">kg</span>
                          <input
                            type="text"
                            value={editingPrice}
                            onChange={(e) => setEditingPrice(e.target.value)}
                            className="w-16 px-2 py-0.5 border border-slate-300 rounded text-[11px] font-semibold focus:outline-none focus:border-emerald-500"
                          />
                          <span className="text-[10px] text-slate-500">kes/kg</span>
                          <button
                            onClick={() => saveEditItem(item.productId)}
                            className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500 text-white rounded"
                          >
                            Save
                          </button>
                          <button
                            onClick={cancelEditItem}
                            className="px-2 py-0.5 text-[10px] font-semibold bg-slate-200 text-slate-700 rounded"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <p className="text-[10px] text-slate-600 leading-tight">
                          {formatKg(item.quantityGrams)} x {(item.unitPriceKes100 / 100).toFixed(0)}
                          {item.priceMode === 'override' ? ' · override' : ''}
                        </p>
                      )}
                    </div>
                    <span className="font-semibold whitespace-nowrap">{formatKes(item.subtotalKes100)}</span>
                    {editingItemId === item.productId ? null : (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => startEditItem(item.productId, item.quantityGrams, item.unitPriceKes100)}
                          className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600"
                          aria-label="Edit item"
                        >
                          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 20h9" />
                            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => posStore.removeItemFromCart(item.productId)}
                          className="p-1 rounded bg-red-100 hover:bg-red-200 text-red-700"
                          aria-label="Remove item"
                        >
                          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Footer (Total + Payment + Actions) */}
            <div className="border-t border-slate-200">
              <div className="px-6 py-3">
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span className="text-slate-600">Total to Pay</span>
                  <span className="text-[#22C55E] text-lg">
                    {formatKes(finalTotalKes100)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  {activeTab.items.length} item{activeTab.items.length !== 1 ? 's' : ''}
                </p>
              </div>

              <div className="px-6 pb-3 space-y-2">
                {creditStep === 'payment' ? (
                  <>
                    {isAdmin && (
                      <div>
                        <label className="text-[11px] text-slate-700 font-bold mb-1 block">Discount (KES)</label>
                        <input
                          type="number"
                          placeholder="0.00"
                          value={discountInput}
                          onChange={(e) => setDiscountInput(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          placeholder="Reason (optional)"
                          value={discountReason}
                          onChange={(e) => setDiscountReason(e.target.value)}
                          className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                    )}

                    <div>
                      <label className="text-[11px] text-slate-700 dark:text-slate-200 font-bold mb-1 block">Cash</label>
                      <div className="relative group">
                        <input
                          type="number"
                          placeholder="0.00"
                          value={activeTab.paymentState.cashPaidKes100 / 100 || ''}
                          onChange={handleCashInputChange}
                          onFocus={handleCashFocus}
                          onBlur={() => handlePaymentFieldBlur('cash', activeTab.paymentState.cashPaidKes100)}
                          className={`w-full pr-12 px-3 py-2.5 border rounded-lg text-xs font-semibold transition-all duration-200 ${
                            focusedPaymentField === 'cash'
                              ? 'border-emerald-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-white ring-2 ring-emerald-500/30 focus:outline-none'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                          }`}
                          inputMode="decimal"
                        />
                        <button
                          onClick={() => {
                            const maxVal = getCashMaxValue();
                            posStore.setPaymentState({ cashPaidKes100: maxVal });
                          }}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-1 text-[10px] font-bold bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:hover:bg-emerald-900/60 rounded text-emerald-700 dark:text-emerald-300 transition-colors"
                          title="Fill with remaining balance"
                        >
                          Max
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-700 dark:text-slate-200 font-bold mb-1 block">M-Pesa</label>
                      <div className="relative group">
                        <input
                          type="number"
                          placeholder="0.00"
                          value={activeTab.paymentState.mpesaPaidKes100 / 100 || ''}
                          onChange={handleMpesaInputChange}
                          onFocus={handleMpesaFocus}
                          onBlur={() => handlePaymentFieldBlur('mpesa', activeTab.paymentState.mpesaPaidKes100)}
                          className={`w-full pr-12 px-3 py-2.5 border rounded-lg text-xs font-semibold transition-all duration-200 ${
                            focusedPaymentField === 'mpesa'
                              ? 'border-emerald-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-white ring-2 ring-emerald-500/30 focus:outline-none'
                              : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
                          }`}
                          inputMode="decimal"
                        />
                        <button
                          onClick={() => {
                            const maxVal = getMpesaMaxValue();
                            posStore.setPaymentState({ mpesaPaidKes100: maxVal });
                          }}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-1 text-[10px] font-bold bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/40 dark:hover:bg-emerald-900/60 rounded text-emerald-700 dark:text-emerald-300 transition-colors"
                          title="Fill with remaining balance"
                        >
                          Max
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                      <span className="font-medium">Remaining balance</span>
                      <span className={`font-bold text-sm ${
                        remainingBalanceKes100 === 0 
                          ? 'text-emerald-600 dark:text-emerald-400' 
                          : 'text-slate-900 dark:text-slate-100'
                      }`}>
                        {formatKes(remainingBalanceKes100)}
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        setCreditMode((prev) => !prev);
                        setError('');
                      }}
                      className={`w-full py-2 text-xs font-bold rounded-lg border ${
                        creditMode
                          ? 'border-amber-400 bg-amber-50 text-amber-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      RECORD BALANCE AS CREDIT
                    </button>
                    {creditMode && (
                      <p className="text-[10px] text-slate-500">
                        Remaining balance will be saved under a customer account.
                      </p>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="text-[11px] text-slate-700 font-bold mb-1 block">Find Debtor</label>
                      <input
                        type="text"
                        placeholder="Search customer..."
                        value={customerSearchTerm}
                        onChange={(e) => {
                          setCustomerSearchTerm(e.target.value);
                          setShowCustomerSearch(true);
                        }}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                      />
                      {customers.length > 0 && (
                        <div className="max-h-24 overflow-y-auto mt-1 space-y-1">
                          {customers.map((c) => (
                            <button
                              key={c.id}
                              onClick={() => handleSelectCustomer(c.id)}
                              className={`block w-full text-left px-2 py-1 rounded border text-xs font-medium ${
                                selectedCustomerId === c.id
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {c.name} {c.phone ? `• ${c.phone}` : ''}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {selectedCustomerId && selectedCustomerBalanceKes100 !== null && (
                      <div className="text-[11px] text-slate-600">
                        Current Balance: <span className="font-semibold">{formatKes(selectedCustomerBalanceKes100)}</span>
                      </div>
                    )}

                    <div className="border-t border-slate-200 pt-3">
                      <p className="text-[11px] font-bold text-slate-700 mb-2">Add New Customer</p>
                      <div className="space-y-2">
                        <input
                          type="text"
                          placeholder="Name"
                          value={newCustomerName}
                          onChange={(e) => setNewCustomerName(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          placeholder="Phone"
                          value={newCustomerPhone}
                          onChange={(e) => setNewCustomerPhone(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          placeholder="Credit limit (KES)"
                          value={newCustomerLimit}
                          onChange={(e) => setNewCustomerLimit(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                        />
                        <button
                          onClick={handleCreateCustomer}
                          className="w-full py-2 bg-amber-100 hover:bg-amber-200 text-amber-700 font-bold rounded-lg text-xs"
                        >
                          Add Customer
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="px-6 pb-4 space-y-2">
                {error && (
                  <p className="text-red-600 text-xs p-2 bg-red-50 rounded font-medium">{error}</p>
                )}

                <button
                  onClick={async () => {
                    if (!activeTab) return;
                    const totalKes100 = finalTotalKes100;

                    const { cashPaidKes100, mpesaPaidKes100 } = activeTab.paymentState;
                    const totalPaid = cashPaidKes100 + mpesaPaidKes100;
                    const remaining = Math.max(0, totalKes100 - totalPaid);

                    if (creditMode && creditStep === 'payment' && remaining > 0) {
                      setCreditStep('customer');
                      setError('');
                      return;
                    }

                    if (!creditMode && remaining > 0) {
                      setError('Payment incomplete. Add cash or M-Pesa.');
                      return;
                    }

                    if (creditMode && remaining > 0 && !selectedCustomerId) {
                      setError('Select or add a customer for credit sale');
                      return;
                    }

                    setLoading(true);
                    try {
                      const { cashPaidKes100, mpesaPaidKes100 } = activeTab.paymentState;
                      const totalPaid = cashPaidKes100 + mpesaPaidKes100;
                      const remaining = Math.max(0, totalKes100 - totalPaid);
                      const salePayload = {
                        clientIdempotencyKey: generateUUID(),
                        cassiererId: isAdmin ? 'owner' : 'cashier',
                        items: activeTab.items.map((item) => ({
                          ...item,
                          productName: item.productName
                        })),
                        totalKes100,
                        discountKes100,
                        discountReason: discountReason.trim() || null,
                        cashPaidKes100,
                        mpesaPaidKes100,
                        creditAmountKes100: remaining,
                        changeGivenKes100: Math.max(0, totalPaid - totalKes100),
                        customerId: remaining > 0 ? selectedCustomerId : null,
                        saleTime: Date.now(),
                        status: remaining > 0 ? 'unpaid' : 'completed',
                        recordedByRole: isAdmin ? 'owner' : 'cashier'
                      };

                      const response = await api.invoke('sale:complete', salePayload);

                      if (!response.success) {
                        setError(response.error || 'Sale failed');
                        return;
                      }

                      posStore.closeTab(activeTab.id);
                      await api.invoke('tabs:close', { tabId: activeTab.id });
                      setShowCheckout(false);
                      navigate(isAdmin ? `/admin/pos/complete/${response.data.saleId}` : `/pos/complete/${response.data.saleId}`);
                    } catch (err) {
                      setError('Sale failed: ' + String(err));
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={
                    loading ||
                    (!creditMode &&
                      finalTotalKes100 >
                        activeTab.paymentState.cashPaidKes100 + activeTab.paymentState.mpesaPaidKes100)
                  }
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold rounded-lg text-sm shadow-md transition-all"
                >
                  {loading
                    ? 'Processing...'
                    : creditMode && creditStep === 'payment' &&
                        finalTotalKes100 >
                          activeTab.paymentState.cashPaidKes100 + activeTab.paymentState.mpesaPaidKes100
                      ? 'CONTINUE TO CUSTOMER'
                      : `COMPLETE PAYMENT (${formatKes(
                          finalTotalKes100
                        )})`}
                </button>

                <button
                  onClick={() => {
                    if (creditStep === 'customer') {
                      setCreditStep('payment');
                      return;
                    }
                    setShowCheckout(false);
                  }}
                  disabled={loading}
                  className="w-full py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg text-xs"
                >
                  {creditStep === 'customer' ? 'Back to Payment' : 'Back to Order'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REPAYMENT PANEL */}
      {showRepaymentPanel && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => {
              setShowRepaymentPanel(false);
              resetRepaymentPanel();
            }}
          />
          <div className="absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-500">Debt Repayment</p>
                <h2 className="text-lg font-bold text-slate-800">Record Repayment</h2>
              </div>
              <button
                onClick={() => {
                  setShowRepaymentPanel(false);
                  resetRepaymentPanel();
                }}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold rounded"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              <div>
                <label className="text-[11px] text-slate-700 font-bold mb-1 block">Find Debtor</label>
                <input
                  type="text"
                  placeholder="Search name or phone..."
                  value={repaymentSearchTerm}
                  onChange={(e) => setRepaymentSearchTerm(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                />
                {repaymentCustomers.length > 0 && (
                  <div className="max-h-28 overflow-y-auto mt-2 space-y-1">
                    {repaymentCustomers.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => handleSelectRepaymentCustomer(c.id)}
                        className={`block w-full text-left px-2 py-1 rounded border text-xs font-medium ${
                          repaymentCustomerId === c.id
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {c.name} {c.phone ? `• ${c.phone}` : ''}
                      </button>
                    ))}
                  </div>
                )}
                {repaymentSearchTerm.trim().length >= 2 && repaymentCustomers.length === 0 && (
                  <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-700">
                    <p>No match found. Add a new debtor below.</p>
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => setRepaymentCustomerName(repaymentSearchTerm.trim())}
                        className="px-2 py-1 rounded bg-white border border-amber-200 text-amber-700 text-[10px] font-bold"
                      >
                        Use as name
                      </button>
                      <button
                        onClick={() => setRepaymentCustomerPhone(repaymentSearchTerm.trim())}
                        className="px-2 py-1 rounded bg-white border border-amber-200 text-amber-700 text-[10px] font-bold"
                      >
                        Use as phone
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {repaymentCustomerId && repaymentCustomerBalanceKes100 !== null && (
                <div className="text-[11px] text-slate-600">
                  Current Balance: <span className="font-semibold">{formatKes(repaymentCustomerBalanceKes100)}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-700 font-bold mb-1 block">Amount (KES)</label>
                  <input
                    type="number"
                    placeholder="0.00"
                    value={repaymentAmount}
                    onChange={(e) => setRepaymentAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-700 font-bold mb-1 block">Method</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['cash', 'mpesa'] as const).map((method) => (
                      <button
                        key={method}
                        onClick={() => setRepaymentMethod(method)}
                        className={`py-2 rounded-lg text-xs font-bold border ${
                          repaymentMethod === method
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {method === 'cash' ? 'Cash' : 'M-Pesa'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <p className="text-[11px] font-bold text-slate-700 mb-2">Add New Debtor</p>
                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder="Name"
                    value={repaymentCustomerName}
                    onChange={(e) => setRepaymentCustomerName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                  <input
                    type="text"
                    placeholder="Phone"
                    value={repaymentCustomerPhone}
                    onChange={(e) => setRepaymentCustomerPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    onClick={handleCreateRepaymentCustomer}
                    className="w-full py-2 bg-amber-100 hover:bg-amber-200 text-amber-700 font-bold rounded-lg text-xs"
                  >
                    Add Debtor
                  </button>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 px-5 py-4 space-y-2">
              {repaymentError && (
                <p className="text-red-600 text-xs p-2 bg-red-50 rounded font-medium">{repaymentError}</p>
              )}
              <button
                onClick={handleRecordRepayment}
                disabled={repaymentLoading}
                className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-bold rounded-lg text-sm"
              >
                {repaymentLoading ? 'Recording...' : 'Record Repayment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK EXPENSE */}
      {showQuickExpense && (
        <div className="fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setShowQuickExpense(false)}
          />
          <div className="absolute right-6 top-20 w-80 bg-white rounded-xl shadow-2xl border border-slate-200 p-4">
            <h3 className="text-sm font-bold text-slate-800 mb-3">Quick Expense</h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={quickExpense.category}
                  onChange={(e) => setQuickExpense({ ...quickExpense, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                >
                  {['transport', 'utilities', 'supplies', 'maintenance', 'wages', 'other'].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (KES)</label>
                <input
                  type="number"
                  value={quickExpense.amount}
                  onChange={(e) => setQuickExpense({ ...quickExpense, amount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Note</label>
                <input
                  type="text"
                  value={quickExpense.note}
                  onChange={(e) => setQuickExpense({ ...quickExpense, note: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-emerald-500"
                  placeholder="e.g., Boda boda"
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => setShowQuickExpense(false)}
                className="py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-lg text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleQuickExpenseSave}
                className="py-2 bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-lg text-xs"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed right-4 top-4 z-[60]">
          <div
            className={`px-4 py-3 rounded-lg shadow-lg text-sm font-semibold ${
              toast.type === 'success'
                ? 'bg-emerald-600 text-white'
                : 'bg-red-600 text-white'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
};

export default POSScreen;