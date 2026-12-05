/* Cumulative balance for one pair in one currency, in integer minor units.
   Positive = in favour of `creditor`. Returns oldest first. */
export function withRunningBalance(tx, creditor) {
  const key = t => t.trans_time || "";
  let run = 0;
  return [...tx]
    .sort((a, b) => key(a).localeCompare(key(b)) || Number(a.transid_pk) - Number(b.transid_pk))
    .map(t => {
      run += (t.creditor === creditor ? 1 : -1) * Number(t.trans_amount || 0);
      return {...t, running: run};
    });
}
