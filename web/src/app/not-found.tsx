import { SearchX } from "lucide-react";
import Link from "next/link";
import { StateMessage } from "@/components/state-message";
import { buttonVariants } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <StateMessage icon={SearchX} title="We could not find this page">
      <p className="mb-4">It may have been deleted.</p>
      <Link href="/" className={buttonVariants()}>
        Back to your datasets
      </Link>
    </StateMessage>
  );
}
