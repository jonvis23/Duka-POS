import { ipcMain } from 'electron';

let SerialPort: any = null;

try {
  const sp = require('serialport');
  SerialPort = sp.SerialPort;
} catch (err) {
  console.warn('SerialPort module not available - printer functionality disabled');
}

// Printer handlers


ipcMain.handle('printer:detectPorts', async () => {
  try {
    if (!SerialPort) {
      return { success: false, error: 'SerialPort module not available', data: [] };
    }
    const ports = await SerialPort.list();

    const likelyPorts = ports.map((port) => ({
      path: port.path,
      manufacturer: port.manufacturer || 'Unknown',
      description: port.path
    }));

    return { success: true, data: likelyPorts };
  } catch (error) {
    console.error('printer:detectPorts error:', error);
    return { success: false, error: String(error), data: [] };
  }
});

ipcMain.handle('printer:test', async (_event, { comPort }: { comPort: string }) => {
  try {
    if (!SerialPort) {
      return { success: false, error: 'SerialPort module not available' };
    }
    const port = new SerialPort({ path: comPort, baudRate: 9600 });

    return new Promise((resolve) => {
      port.open((err) => {
        if (err) {
          resolve({ success: false, error: String(err) });
          return;
        }

        // ESC/POS: Initialize + test text + cut
        const buffer = Buffer.from([
          0x1b, 0x40, // Initialize
          ...Buffer.from('TEST PRINT\n\n', 'utf-8'),
          0x1d, 0x56, 0x41, 0x00 // Cut
        ]);

        port.write(buffer, (err) => {
          if (err) {
            port.close();
            resolve({ success: false, error: String(err) });
            return;
          }

          setTimeout(() => {
            port.close(() => {
              resolve({ success: true });
            });
          }, 1000);
        });
      });
    });
  } catch (error) {
    console.error('printer:test error:', error);
    return { success: false, error: String(error) };
  }
});

interface ReceiptData {
  shopName: string;
  shopPhone: string;
  saleId: string;
  saleTime: number;
  cashierLabel: string;
  items: Array<{
    name: string;
    quantityKg: number;
    unitPriceKes: number;
    subtotalKes: number;
    priceMode: string;
  }>;
  totalKes: number;
  cashPaidKes: number;
  mpesaPaidKes: number;
  creditAmountKes: number;
  changeGivenKes: number;
  customerName?: string;
  customerNewBalance?: number;
}

interface ReceiptSettings {
  storeName?: string;
  storePhone?: string;
  footerMessage?: string;
}

function buildReceiptBuffer(receipt: ReceiptData, settings?: ReceiptSettings): Buffer {
  let text = '';

  // Initialize & center
  text += '\x1B\x40'; // Initialize
  text += '\x1B\x61\x01'; // Center

  // Header
  text += '================================\n';
  const displayStoreName = settings?.storeName || receipt.shopName;
  text += displayStoreName + '\n';
  const displayPhone = settings?.storePhone || receipt.shopPhone;
  if (displayPhone) {
    text += 'Tel: ' + displayPhone + '\n';
  }
  text += '================================\n';

  // Date/time
  const date = new Date(receipt.saleTime);
  const dateStr = date.toLocaleDateString('en-KE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = date.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });

  text += '\x1B\x61\x00'; // Left align
  text += `Date: ${dateStr}  ${timeStr}\n`;
  text += `Cashier: ${receipt.cashierLabel}\n`;
  text += '--------------------------------\n';

  // Items
  for (const item of receipt.items) {
    const qtyStr = item.quantityKg.toFixed(2);
    const priceStr = item.unitPriceKes.toFixed(0);
    const subtotalStr = item.subtotalKes.toFixed(2);

    // Format: Name, qty x price, subtotal
    text += `${item.name}\n`;
    text += `  ${qtyStr}kg x${priceStr}  ${subtotalStr}\n`;

    if (item.priceMode === 'wholesale') {
      text += '  (wholesale rate)\n';
    }
  }

  text += '--------------------------------\n';

  // Summary
  text += `SUBTOTAL               ${receipt.totalKes.toFixed(2)}\n`;
  text += '--------------------------------\n';

  text += `Cash paid              ${receipt.cashPaidKes.toFixed(2)}\n`;
  text += `M-Pesa paid            ${receipt.mpesaPaidKes.toFixed(2)}\n`;
  text += `Change                 ${receipt.changeGivenKes.toFixed(2)}\n`;

  text += '--------------------------------\n';
  text += `TOTAL PAID             ${receipt.totalKes.toFixed(2)}\n`;

  // Credit section
  if (receipt.creditAmountKes > 0 && receipt.customerName) {
    text += '================================\n';
    text += `Customer: ${receipt.customerName}\n`;
    text += `Credit this sale:        ${receipt.creditAmountKes.toFixed(2)}\n`;
    text += `New balance:             ${receipt.customerNewBalance?.toFixed(2)}\n`;
  }

  text += '================================\n';
  text += '\x1B\x61\x01'; // Center
  
  // Footer message
  if (settings?.footerMessage) {
    text += settings.footerMessage + '\n';
  } else {
    text += 'Asante kwa kununua!\n';
  }
  
  text += `Sale ID: ${receipt.saleId.substring(0, 6).toUpperCase()}\n`;
  text += '================================\n';

  // Auto-cut
  text += '\x1D\x56\x41\x00';

  return Buffer.from(text, 'utf-8');
}

ipcMain.handle('printer:print', async (_event, { receiptData, comPort, receiptSettings }: { receiptData: ReceiptData; comPort: string; receiptSettings?: ReceiptSettings }) => {
  try {
    if (!SerialPort) {
      return { success: false, error: 'SerialPort module not available' };
    }
    const port = new SerialPort({ path: comPort, baudRate: 9600 });

    return new Promise((resolve) => {
      port.open((err) => {
        if (err) {
          resolve({ success: false, error: String(err) });
          return;
        }

        const buffer = buildReceiptBuffer(receiptData, receiptSettings);

        port.write(buffer, (err) => {
          if (err) {
            port.close();
            resolve({ success: false, error: String(err) });
            return;
          }

          setTimeout(() => {
            port.close(() => {
              resolve({ success: true });
            });
          }, 2000);
        });
      });
    });
  } catch (error) {
    console.error('printer:print error:', error);
    return { success: false, error: String(error) };
  }
});

export {};
