import { useCallback, useEffect, useRef, useState } from "react";
import { paymentsApi } from "../services/api";

const EMPTY_LOOKUP = { key: "", loading: false, error: "", result: null };

export function accountLookupKey(bankCode, accountNumber) {
  return `${String(bankCode || "").trim()}:${String(accountNumber || "").trim()}`;
}

export default function useHePaidAccountLookup() {
  const [lookup, setLookup] = useState(EMPTY_LOOKUP);
  const requestId = useRef(0);

  const reset = useCallback(() => {
    requestId.current += 1;
    setLookup(EMPTY_LOOKUP);
  }, []);

  const resolve = useCallback(async ({ bank_code, account_number }) => {
    const key = accountLookupKey(bank_code, account_number);
    if (!bank_code || !/^\d{10}$/.test(account_number || "")) {
      setLookup({ key, loading: false, error: "Choose a bank and enter a 10-digit account number.", result: null });
      return null;
    }

    const currentRequest = ++requestId.current;
    setLookup({ key, loading: true, error: "", result: null });
    try {
      const result = await paymentsApi.resolveHePaidAccount({ bank_code, account_number });
      if (requestId.current === currentRequest) {
        if (!result?.account_name) throw new Error("No account name was returned. Check the details and try again.");
        setLookup({ key, loading: false, error: "", result });
      }
      return result;
    } catch (error) {
      if (requestId.current === currentRequest) {
        setLookup({
          key,
          loading: false,
          error: error?.message || "Could not verify this account. Check the details and try again.",
          result: null,
        });
      }
      return null;
    }
  }, []);

  useEffect(() => () => { requestId.current += 1; }, []);

  return { lookup, reset, resolve };
}
