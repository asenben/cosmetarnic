// What the bank account for paid listings is made of, and how an IBAN is checked and shown. Kept
// apart from bankDetails.ts so that the administrator's form can use it in the browser.

// The bank account that paid listings are paid to.
export type BankDetails = {
  // Who the account belongs to. Banks ask for it with every transfer.
  recipient: string;
  // Without spaces, in capitals: "BG80BNBG96611020345678".
  iban: string;
  bank: string;
  bic: string;
};

export const EMPTY_BANK_DETAILS: BankDetails = { recipient: "", iban: "", bank: "", bic: "" };

export const BANK_LIMITS = { recipient: 70, bank: 70 };

export type BankErrors = Partial<Record<keyof BankDetails, string>>;

// "BG80BNBG96611020345678" as it is easiest to read and copy: "BG80 BNBG 9661 1020 3456 78".
export const formatIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, "$1 ");

// Whether an IBAN is written correctly, by its check digits (ISO 13616): the first four
// characters moved to the end, letters turned into numbers (A = 10 … Z = 35), and the whole
// number divided by 97 must leave 1.
export function isValidIban(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
}
