import { CalendarClock } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { formatINR } from "@/lib/utils/format";

interface UpcomingBillsProps {
  bills: { label: string; amount: number }[];
}

export function UpcomingBills({ bills }: UpcomingBillsProps) {
  if (bills.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Upcoming bills</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted">No upcoming bills. You're all clear.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upcoming bills</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {bills.map((bill, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CalendarClock size={16} className="text-muted" />
              <span className="text-sm">{bill.label}</span>
            </div>
            <span className="text-sm font-semibold tabular-nums">
              {formatINR(bill.amount)}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
