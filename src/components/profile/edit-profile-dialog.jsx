"use client";

// Edit-profile dialog for the signed-in user (Milestone 8). Opened from the
// "Edit profile" button on the own-profile page. Calls updateProfileAction,
// which re-validates on the server, then refreshes the route so the saved
// values render. Skills are edited as a comma-separated list.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { updateProfileAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LIMITS } from "@/lib/validation";

const splitSkills = (text) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export function EditProfileDialog({ profile }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({
    name: profile.name ?? "",
    role: profile.role ?? "",
    bio: profile.bio ?? "",
    location: profile.location ?? "",
    skills: (profile.skills ?? []).join(", "),
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  async function onSubmit(event) {
    event.preventDefault();
    setErrors({});
    setFormError("");
    setPending(true);

    const result = await updateProfileAction({
      name: values.name,
      role: values.role,
      bio: values.bio,
      location: values.location,
      skills: splitSkills(values.skills),
    });

    setPending(false);
    if (!result.ok) {
      if (result.error?.details) setErrors(result.error.details);
      else setFormError(result.error?.message ?? "Could not save your profile.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  const field = (name, label, { type = "text", textarea = false, rows = 3, maxLength } = {}) => {
    const errorId = `edit-${name}-error`;
    const hasError = Boolean(errors[name]);
    const Control = textarea ? Textarea : Input;
    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`edit-${name}`} className="text-sm font-medium text-foreground">
          {label}
        </label>
        <Control
          id={`edit-${name}`}
          name={name}
          type={textarea ? undefined : type}
          rows={textarea ? rows : undefined}
          maxLength={maxLength}
          value={values[name]}
          onChange={update(name)}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? errorId : undefined}
        />
        {hasError && (
          <p id={errorId} className="text-xs text-destructive" role="alert">
            {errors[name]}
          </p>
        )}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button variant="outline" className="h-9 rounded-full px-4 font-semibold" />}
      >
        <Pencil />
        Edit profile
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogDescription>Update how you appear to other developers.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          {field("name", "Name", { maxLength: LIMITS.nameLength })}
          {field("role", "Role", { maxLength: LIMITS.roleLength })}
          {field("bio", "Bio", { textarea: true, maxLength: LIMITS.bioLength })}
          {field("location", "Location", { maxLength: LIMITS.locationLength })}
          <div className="flex flex-col gap-1.5">
            {field("skills", "Skills")}
            <p className="text-xs text-muted-foreground">Comma-separated, e.g. React, Node.js, PostgreSQL.</p>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
