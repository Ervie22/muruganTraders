export const BluetoothEscposPrinter: {
    ALIGN: { LEFT: number; CENTER: number; RIGHT: number };
    printerAlign(align: number): Promise<void>;  // 👈 add this
    printText(text: string, options?: object): Promise<void>;
    printColumn(
      columnWidths: number[],
      columnAligns: number[],
      columnTexts: string[],
      options?: object
    ): Promise<void>;
    printPic(base64: string, options?: object): Promise<void>;
    printBarCode(
      str: string,
      nType: number,
      nWidthX: number,
      nHeight: number,
      nHriFontType: number,
      nHriFontPosition: number
    ): Promise<void>;
    printQRCode(str: string, size: number, correctionLevel: number): Promise<void>;
    printReceipt(text: string): Promise<void>;
    cutOnePoint(): Promise<void>;
  };