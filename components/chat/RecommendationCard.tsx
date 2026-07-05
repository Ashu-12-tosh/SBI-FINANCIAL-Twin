import { PiggyBank, TrendingUp, Shield, Landmark } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { ProductRecommendation } from "@/types/agent";

const productIcon: Record<ProductRecommendation["product"], typeof PiggyBank> = {
  FD: PiggyBank,
  SIP: TrendingUp,
  Insurance: Shield,
  Loan: Landmark,
};

const priorityVariant: Record<ProductRecommendation["priority"], "critical" | "warning" | "neutral"> = {
  high: "critical",
  medium: "warning",
  low: "neutral",
};

export function RecommendationCard({ rec }: { rec: ProductRecommendation }) {
  const Icon = productIcon[rec.product];

  return (
    <Card className="shrink-0 w-72">
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-2.5">
          <div className="w-9 h-9 rounded-lg bg-accent/15 flex items-center justify-center">
            <Icon size={16} className="text-accent" />
          </div>
          <Badge variant={priorityVariant[rec.priority]}>{rec.priority} priority</Badge>
        </div>
        <p className="text-sm font-semibold">{rec.title}</p>
        <p className="text-xs text-muted mt-1.5 leading-relaxed">{rec.rationale}</p>
        {rec.estimatedBenefit && (
          <p className="text-xs text-success mt-2 font-medium">{rec.estimatedBenefit}</p>
        )}
      </CardContent>
    </Card>
  );
}
