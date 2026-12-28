import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TechTag } from "@/components/shared/tech-tag";
import { paths } from "@/lib/paths";

// Card of topics, each opening its posts. `topics` is [{ name, posts }], where
// `posts` is the text shown after the name.
export function TopicList({ title, topics }) {
  return (
    <Card className="gap-3 shadow-xs">
      <CardHeader>
        <CardTitle className="font-semibold">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-wrap gap-2">
          {topics.map((topic) => (
            <li key={topic.name}>
              <Link
                href={paths.topic(topic.name)}
                prefetch={false}
                className="group/topic block rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                <TechTag className="h-7 px-2.5 text-[13px] group-hover/topic:text-foreground">
                  {topic.name}
                  <span className="text-muted-foreground">· {topic.posts}</span>
                </TechTag>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
