import { Wallet, Landmark } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { formatINR } from "@/lib/utils/format";
import type { Account } from "@/types/db";

const accountTypeLabel: Record<Account["type"], string> = {
  savings: "Savings Account",
  salary: "Salary Account",
  current: "Current Account",
};

export function AccountsOverview({ accounts }: { accounts: Account[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your accounts</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className="flex items-center justify-between rounded-xl bg-surface2/50 p-3.5"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/15 flex items-center justify-center">
                {acc.type === "salary" ? (
                  <Landmark size={16} className="text-primary" />
                ) : (
                  <Wallet size={16} className="text-primary" />
                )}
              </div>
              <div>
                <p className="text-sm font-medium">{accountTypeLabel[acc.type]}</p>
                {!acc.has_upi && (
                  <Badge variant="warning" className="mt-1">
                    UPI inactive
                  </Badge>
                )}
              </div>
            </div>
            <p className="text-sm font-semibold tabular-nums">
              {formatINR(acc.balance)}
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
