"use client";

// Edit-profile dialog for the signed-in user (Milestone 8). Opened from the
// "Edit profile" button on the own-profile page. Calls updateProfileAction,
// which re-validates on the server, then refreshes the route so the saved
// values render. Skills are edited as a comma-separated list.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Pencil, X } from "lucide-react";
import { attempt } from "@/lib/attempt";
import { updateProfileAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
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

// Suggested job titles shown in the Role dropdown. A datalist still lets the
// user type their own, so existing custom roles are never lost.
const ROLE_SUGGESTIONS = [
  "Developer",
  "Frontend Developer",
  "Backend Developer",
  "Full-stack Developer",
  "Mobile Developer",
  "DevOps Engineer",
  "Data Scientist",
  "Machine Learning Engineer",
  "Software Engineer",
  "Engineering Manager",
  "Product Designer",
  "Product Manager",
  "QA Engineer",
  "Student",
];

// City + Country are composed into the single `location` string on save, so no
// schema change is needed. Cap each part so "City, Country" fits locationLength.
const LOCATION_PART_MAX = Math.max(1, Math.floor((LIMITS.locationLength - 2) / 2));

export function EditProfileDialog({ profile }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const locationParts = (profile.location ?? "").split(",");
  const [values, setValues] = useState({
    name: profile.name ?? "",
    role: profile.role ?? "",
    bio: profile.bio ?? "",
    city: (locationParts[0] ?? "").trim(),
    country: locationParts.slice(1).join(",").trim(),
    image: profile.image ?? "",
    bannerImage: profile.bannerImage ?? "",
    skills: (profile.skills ?? []).join(", "),
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState({ image: false, bannerImage: false });
  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  const anyUploading = uploading.image || uploading.bannerImage;

  const update = (field) => (event) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  // Upload a chosen image to Supabase Storage via /api/uploads (auth-gated,
  // rate-limited, validated server-side) and keep only the returned public URL.
  async function uploadImage(field, file) {
    if (!file) return;
    setFormError("");
    setUploading((current) => ({ ...current, [field]: true }));
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error?.message || "Couldn't upload that image.");
      }
      const data = await res.json();
      setValues((current) => ({ ...current, [field]: data.url }));
    } catch (error) {
      setFormError(error.message || "Couldn't upload that image.");
    } finally {
      setUploading((current) => ({ ...current, [field]: false }));
    }
  }

  const onFile = (field) => (event) => {
    uploadImage(field, event.target.files?.[0]);
    event.target.value = ""; // allow re-selecting the same file
  };

  async function onSubmit(event) {
    event.preventDefault();
    // Don't save mid-upload: values.image/bannerImage would still be empty and
    // the save would silently clear the photo the user just picked.
    if (anyUploading) {
      setFormError("Please wait for the image to finish uploading.");
      return;
    }
    setErrors({});
    setFormError("");
    setPending(true);

    const location = [values.city, values.country]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(", ");
    const result = await attempt(updateProfileAction({
      name: values.name,
      role: values.role,
      bio: values.bio,
      location,
      image: values.image,
      bannerImage: values.bannerImage,
      skills: splitSkills(values.skills),
    }));

    setPending(false);
    if (!result.ok) {
      if (result.error?.details) setErrors(result.error.details);
      else setFormError(result.error?.message ?? "Could not save your profile.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  const field = (
    name,
    label,
    { type = "text", textarea = false, rows = 3, maxLength, className, list } = {}
  ) => {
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
          className={className}
          list={list}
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
        <form onSubmit={onSubmit} noValidate className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1">
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}

          {/* Cover banner + profile photo. Previews show the uploaded URL; the
              banner sits behind the avatar, mirroring the profile layout. */}
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">Cover banner &amp; photo</span>
            <div className="relative mb-8">
              <div className="h-24 w-full overflow-hidden rounded-xl border border-border bg-muted">
                {values.bannerImage ? (
                  // eslint-disable-next-line @next/next/no-img-element -- preview of a user-uploaded cover; next/image adds no real benefit here
                  <img src={values.bannerImage} alt="" className="h-full w-full object-cover" />
                ) : null}
              </div>
              <div className="absolute top-2 right-2 flex gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  disabled={uploading.bannerImage}
                  onClick={() => bannerInputRef.current?.click()}
                >
                  {uploading.bannerImage ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                  {values.bannerImage ? "Change" : "Add banner"}
                </Button>
                {values.bannerImage && (
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="secondary"
                    aria-label="Remove banner"
                    onClick={() => setValues((current) => ({ ...current, bannerImage: "" }))}
                  >
                    <X />
                  </Button>
                )}
              </div>
              {/* Avatar overlapping the banner's bottom-left. */}
              <div className="absolute -bottom-6 left-4 flex items-end gap-2">
                <UserAvatar
                  user={{ image: values.image, name: values.name || "U", avatarColor: profile.avatarColor }}
                  className="size-16 ring-4 ring-background"
                />
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  className="mb-1"
                  disabled={uploading.image}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {uploading.image ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                  {values.image ? "Change photo" : "Add photo"}
                </Button>
                {values.image && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    className="mb-1"
                    onClick={() => setValues((current) => ({ ...current, image: "" }))}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onFile("image")}
            />
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={onFile("bannerImage")}
            />
          </div>

          {field("name", "Name", { maxLength: LIMITS.nameLength })}
          {field("role", "Role", { maxLength: LIMITS.roleLength, list: "edit-role-options" })}
          <datalist id="edit-role-options">
            {ROLE_SUGGESTIONS.map((role) => (
              <option key={role} value={role} />
            ))}
          </datalist>
          {field("bio", "Bio", { textarea: true, maxLength: LIMITS.bioLength, className: "resize-none" })}
          <div className="grid grid-cols-2 gap-3">
            {field("city", "City", { maxLength: LOCATION_PART_MAX })}
            {field("country", "Country", { maxLength: LOCATION_PART_MAX })}
          </div>
          <div className="flex flex-col gap-1.5">
            {field("skills", "Skills")}
            <p className="text-xs text-muted-foreground">Comma-separated, e.g. React, Node.js, PostgreSQL.</p>
          </div>
          {/* Stays in view while the fields scroll. */}
          <DialogFooter className="sticky bottom-0 z-10 bg-background">
            <DialogClose render={<Button variant="outline" type="button" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending || anyUploading}>
              {pending ? "Saving…" : anyUploading ? "Uploading…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
