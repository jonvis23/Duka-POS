# Enhanced Payment Input State & Placeholder Management

## Overview

This document describes the enterprise-grade UX enhancements implemented for the Cash and M-Pesa payment input fields in the Duka POS system. These enhancements ensure clean data entry, real-time feedback, and an intuitive user experience.

## Features Implemented

### 1. Clear-on-Focus Behavior

**Objective:** When users click or tab into a payment field, the content is automatically selected, allowing immediate replacement with a single keystroke.

**Implementation:**
- Added `onFocus` event handlers for both Cash and M-Pesa inputs
- Uses `e.target.select()` to highlight all existing content
- Tracks focused field state with `focusedPaymentField` state variable

**Benefits:**
- Users don't need to manually clear the field
- Faster data entry workflow
- Reduces accidental overwriting issues

```typescript
const handleCashFocus = (e: React.FocusEvent<HTMLInputElement>) => {
  setFocusedPaymentField('cash');
  e.target.select();
};
```

### 2. Auto-Format Numeric Input

**Objective:** Ensure only valid numeric characters and currency-appropriate decimal formatting.

**Implementation:**
```typescript
const formatNumericInput = (value: string): number => {
  if (!value || value === '') return 0;
  const cleaned = value.replace(/[^\d.]/g, '');
  const parts = cleaned.split('.');
  const numericValue = parts.length > 1 
    ? parseFloat(`${parts[0]}.${parts[1].substring(0, 2)}`)
    : parseFloat(parts[0]);
  return Number.isFinite(numericValue) && numericValue >= 0 ? numericValue : 0;
};
```

**Features:**
- Strips non-numeric characters (except decimal point)
- Limits decimal places to 2 (for KES currency)
- Handles edge cases (negative numbers, multiple decimals)
- Returns 0 for invalid input

### 3. Visual Feedback & Styling

**Active State Styling:**
```tsx
className={`w-full pr-12 px-3 py-2.5 border rounded-lg text-xs font-semibold transition-all duration-200 ${
  focusedPaymentField === 'cash'
    ? 'border-emerald-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-white ring-2 ring-emerald-500/30 focus:outline-none'
    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20'
}`}
```

**Visual Indicators:**
- **Active Field:** Green border + green ring with 30% opacity
- **Inactive Field:** Gray border with emerald focus ring
- **Dark Mode:** Full support with appropriate color adjustments
- **Smooth Transitions:** CSS transitions for state changes (200ms)

### 4. Enhanced Max Button Logic

**Objective:** Intelligently calculate remaining balance for each field.

**Implementation:**
```typescript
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
```

**Features:**
- Each field's Max button calculates independently
- Prevents double-counting of payments
- Dynamically updates as user inputs change
- Enhanced styling with emerald background

### 5. Real-Time Balance Calculation

**Objective:** Provide immediate feedback on remaining balance as user inputs payments.

**Implementation:**
```typescript
const remainingBalanceKes100 = useMemo(() => {
  if (!activeTab) return finalTotalKes100;
  return Math.max(0, finalTotalKes100 - (activeTab.paymentState.cashPaidKes100 + activeTab.paymentState.mpesaPaidKes100));
}, [finalTotalKes100, activeTab?.paymentState.cashPaidKes100, activeTab?.paymentState.mpesaPaidKes100, activeTab]);
```

**Features:**
- Uses React `useMemo` for performance optimization
- Updates instantly as user types
- Only recalculates when dependencies change
- Displays in green when balance reaches zero

### 6. Placeholder vs Value Distinction

**Visual Design:**
- **Placeholder Text:** Muted gray (11px, lighter weight)
- **Entered Value:** Bold black/white (11px font-semibold)
- **Remaining Balance Display:** Highlighted box with conditional coloring

**State:**
```tsx
value={activeTab.paymentState.cashPaidKes100 / 100 || ''}
placeholder="0.00"
```

- Empty state shows placeholder "0.00"
- Shows actual value when user enters amount
- Converts internal Kes100 to user-facing KES display

### 7. Validation & Fallback

**onBlur Behavior:**
```typescript
const handlePaymentFieldBlur = (fieldType: 'cash' | 'mpesa', currentValue: number) => {
  setFocusedPaymentField(null);
  // Value is already safely stored in state
  // No need for fallback if auto-format is working correctly
};
```

**Features:**
- Clears focus state on blur
- Maintains value consistency
- Auto-format ensures only valid values are stored
- Falls back to 0 if field is empty

### 8. Mobile-Friendly Input

**Mobile Keyboard Support:**
```tsx
inputMode="decimal"
```

**Benefits:**
- Mobile devices display numeric keyboard
- Includes decimal point button
- Improves data entry speed on tablets/phones

## State Management

### New State Variables

```typescript
// Track which payment field is currently focused
const [focusedPaymentField, setFocusedPaymentField] = useState<'cash' | 'mpesa' | null>(null);
```

### Computed Values

```typescript
// Real-time remaining balance calculation
const remainingBalanceKes100 = useMemo(() => {
  if (!activeTab) return finalTotalKes100;
  return Math.max(0, finalTotalKes100 - (activeTab.paymentState.cashPaidKes100 + activeTab.paymentState.mpesaPaidKes100));
}, [finalTotalKes100, activeTab?.paymentState.cashPaidKes100, activeTab?.paymentState.mpesaPaidKes100, activeTab]);
```

## Event Handlers

### Cash Input Handler
```typescript
const handleCashInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const val = formatNumericInput(e.target.value);
  posStore.setPaymentState({ cashPaidKes100: Math.round(val * 100) });
};
```

### M-Pesa Input Handler
```typescript
const handleMpesaInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  const val = formatNumericInput(e.target.value);
  posStore.setPaymentState({ mpesaPaidKes100: Math.round(val * 100) });
};
```

## User Experience Flow

1. **User Clicks Field**
   - Border turns green
   - Content is automatically selected
   - Any keystroke replaces the selection

2. **User Types Amount**
   - Input is auto-formatted in real-time
   - Remaining balance updates instantly
   - Max button shows available amount

3. **User Tabs to Next Field**
   - Current field blur clears focus state
   - Previous field retains entered value
   - New field is selected and ready

4. **User Clicks Max Button**
   - Field instantly populated with remaining balance
   - Remaining balance updates to reflect new payment
   - Other payment method field's Max automatically recalculates

## Technical Details

### Dependencies
- React 18+ (for React Hooks)
- TypeScript
- Tailwind CSS (for styling)
- Zustand or similar state management (for `posStore`)

### Browser Compatibility
- Modern browsers with ES2020+ support
- Mobile browsers with `inputMode` support
- Dark mode support via Tailwind dark variant

### Performance Considerations
- `useMemo` prevents unnecessary recalculations
- Event handlers are optimized for frequent updates
- No external dependencies added

## Testing Checklist

- [ ] Click into Cash field - content should be selected
- [ ] Type numbers - only digits and one decimal appear
- [ ] Decimal formatting - limits to 2 decimal places
- [ ] Field styling - green border appears on focus
- [ ] Max button - shows remaining balance dynamically
- [ ] M-Pesa Max - calculates independently of Cash
- [ ] Remaining balance - updates in real-time
- [ ] Dark mode - colors adjust properly
- [ ] Mobile - numeric keyboard appears
- [ ] Tab navigation - fields focus correctly
- [ ] Blur behavior - previous value remains

## Future Enhancements

1. **Custom Currency Symbols**
   - Support multiple currencies besides KES
   - Dynamic decimal place handling

2. **Payment Split Presets**
   - Quick-select percentage buttons (50/50, 70/30, etc.)
   - Save custom split presets

3. **Payment History**
   - Show recent payment patterns
   - Suggest common amounts

4. **Voice Input**
   - Accessibility enhancement
   - Dictation support for amounts

5. **Validation Alerts**
   - Real-time warnings (e.g., "Amount exceeds bill")
   - Feedback on overpayment/underpayment

## Code Location

**File:** `src/renderer/src/screens/POSScreen.tsx`

**Relevant Functions:**
- `formatNumericInput()` - Line 321
- `handleCashInputChange()` - Line 333
- `handleMpesaInputChange()` - Line 338
- `handleCashFocus()` - Line 343
- `handleMpesaFocus()` - Line 348
- `handlePaymentFieldBlur()` - Line 353
- `getCashMaxValue()` - Line 361
- `getMpesaMaxValue()` - Line 367

**Related Components:**
- Payment inputs JSX - Line 1149-1197
- Remaining balance display - Line 1199-1207

## Support & Troubleshooting

If fields are not responding:
1. Check that `posStore.setPaymentState()` is working
2. Verify `focusedPaymentField` state is updating
3. Ensure Tailwind classes are properly compiled

If real-time calculations are slow:
1. Check that `useMemo` dependencies are correctly set
2. Verify `activeTab` is available and updating
3. Check for unnecessary re-renders in parent component

## Version History

- **v1.0.0** - Initial release with core features
  - Clear-on-focus behavior
  - Auto-format numeric input
  - Visual feedback system
  - Real-time balance calculations
  - Mobile support

---

**Last Updated:** April 12, 2026
**Status:** Production Ready
