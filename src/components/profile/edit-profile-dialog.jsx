"use client";

// Edit-profile dialog for the signed-in user (Milestone 8). Opened from the
// "Edit profile" button on the own-profile page. Calls updateProfileAction,
// which re-validates on the server, then refreshes the route so the saved
// values render. Skills are edited as a comma-separated list. Laid out like the
// profile itself: banner and photo on top (press them to change), then the fields,
// with Save always in reach in the bar above.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Pencil, X } from "lucide-react";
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
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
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

function formValues(profile) {
  const [city = "", ...country] = (profile.location ?? "").split(",");
  return {
    name: profile.name ?? "",
    role: profile.role ?? "",
    bio: profile.bio ?? "",
    city: city.trim(),
    country: country.join(",").trim(),
    image: profile.image ?? "",
    bannerImage: profile.bannerImage ?? "",
    skills: (profile.skills ?? []).join(", "),
  };
}

// A tall box with its label inside, which moves up once there is text or focus
// (as on the sign-up form), and a count of the characters used while typing.
function Field({ id, label, value, error, hint, multiline = false, maxLength, ...props }) {
  const Control = multiline ? Textarea : Input;
  const note = error || hint;
  return (
    <div>
      <div
        className={cn(
          "group relative rounded-md border border-foreground/25 transition-colors focus-within:border-ring focus-within:ring-1 focus-within:ring-ring",
          error && "border-destructive"
        )}
      >
        <Control
          id={id}
          value={value}
          maxLength={maxLength}
          placeholder=" " // lets CSS tell an empty field from a filled one
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cn(
            "peer rounded-md border-0 bg-transparent px-3 text-base shadow-none focus-visible:ring-0 aria-invalid:ring-0 md:text-base dark:bg-transparent",
            multiline ? "mt-6 mb-1.5 min-h-20 resize-none py-0" : "h-14 pt-6 pb-1.5"
          )}
          {...props}
        />
        <label
          htmlFor={id}
          className="pointer-events-none absolute top-2 left-3 text-xs text-muted-foreground transition-all peer-placeholder-shown:top-4 peer-placeholder-shown:text-base peer-focus:top-2 peer-focus:text-xs peer-focus:text-brand-soft-foreground"
        >
          {label}
        </label>
        {maxLength && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-3 hidden text-xs text-muted-foreground tabular-nums group-focus-within:block"
          >
            {value.length} / {maxLength}
          </span>
        )}
      </div>
      {note && (
        <p
          id={`${id}-note`}
          role={error ? "alert" : undefined}
          className={cn("mt-1 px-1 text-xs", error ? "text-destructive" : "text-muted-foreground")}
        >
          {note}
        </p>
      )}
    </div>
  );
}

// Round button on top of a picture.
function PictureButton({ label, busy = false, children, ...props }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-lg"
      className="rounded-full bg-background/65 text-foreground backdrop-blur-sm hover:bg-background/85 dark:hover:bg-background/85"
      aria-label={label}
      title={label}
      disabled={busy}
      {...props}
    >
      {busy ? <Loader2 className="size-5 animate-spin" /> : children}
    </Button>
  );
}

export function EditProfileDialog({ profile }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(() => formValues(profile));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState({ image: false, bannerImage: false });
  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  const anyUploading = uploading.image || uploading.bannerImage;

  // Start from what is saved each time, not from edits abandoned earlier.
  function handleOpenChange(next) {
    if (next) {
      setValues(formValues(profile));
      setErrors({});
      setFormError("");
    }
    setOpen(next);
  }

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

  const field = (name, label, props) => (
    <Field
      id={`edit-${name}`}
      name={name}
      label={label}
      value={values[name]}
      error={errors[name]}
      onChange={update(name)}
      {...props}
    />
  );
  const change = (name, value) => setValues((current) => ({ ...current, [name]: value }));

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={<Button variant="outline" className="h-9 rounded-full px-4 font-semibold" />}
      >
        <Pencil />
        Edit profile
      </DialogTrigger>
      {/* Fills the screen on a phone. */}
      <DialogContent
        showCloseButton={false}
        className="flex h-dvh max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 ring-0 sm:h-auto sm:max-h-[90dvh] sm:max-w-xl sm:rounded-2xl sm:ring-1"
      >
        <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="flex h-14 shrink-0 items-center gap-4 px-3">
            <DialogClose
              render={
                <Button type="button" variant="ghost" size="icon-lg" className="rounded-full" aria-label="Close" title="Close" />
              }
            >
              <X className="size-5" />
            </DialogClose>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription className="sr-only">Update how you appear to other developers.</DialogDescription>
            <Button type="submit" className="ml-auto h-9 rounded-full px-5 font-bold" disabled={pending || anyUploading}>
              {pending ? "Saving…" : anyUploading ? "Uploading…" : "Save"}
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pb-6">
            <div className="relative flex aspect-[3/1] w-full items-center justify-center bg-muted">
              {values.bannerImage && (
                // eslint-disable-next-line @next/next/no-img-element -- preview of a user-uploaded cover; next/image adds no real benefit here
                <img src={values.bannerImage} alt="" className="absolute inset-0 size-full object-cover" />
              )}
              <div className="relative flex gap-3">
                <PictureButton
                  label={values.bannerImage ? "Change banner" : "Add banner"}
                  busy={uploading.bannerImage}
                  onClick={() => bannerInputRef.current?.click()}
                >
                  <Camera className="size-5" />
                </PictureButton>
                {values.bannerImage && !uploading.bannerImage && (
                  <PictureButton label="Remove banner" onClick={() => change("bannerImage", "")}>
                    <X className="size-5" />
                  </PictureButton>
                )}
              </div>
            </div>
            <div className="flex items-end gap-3 px-4">
              <div className="relative -mt-12 w-fit">
                <UserAvatar
                  user={{ image: values.image, name: values.name || "U", avatarColor: profile.avatarColor }}
                  className="size-24 ring-4 ring-background [&_[data-slot=avatar-fallback]]:text-4xl"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <PictureButton
                    label={values.image ? "Change photo" : "Add photo"}
                    busy={uploading.image}
                    onClick={() => avatarInputRef.current?.click()}
                  >
                    <Camera className="size-5" />
                  </PictureButton>
                </div>
              </div>
              {values.image && !uploading.image && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="rounded-full text-muted-foreground"
                  onClick={() => change("image", "")}
                >
                  Remove photo
                </Button>
              )}
            </div>
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={onFile("image")} />
            <input ref={bannerInputRef} type="file" accept="image/*" className="hidden" onChange={onFile("bannerImage")} />

            <div className="mt-5 flex flex-col gap-5 px-4">
              {formError && (
                <p role="alert" className="text-sm text-destructive">
                  {formError}
                </p>
              )}
              {field("name", "Name", { maxLength: LIMITS.nameLength })}
              {field("bio", "Bio", { multiline: true, maxLength: LIMITS.bioLength })}
              {field("role", "Role", { maxLength: LIMITS.roleLength, list: "edit-role-options" })}
              <datalist id="edit-role-options">
                {ROLE_SUGGESTIONS.map((role) => (
                  <option key={role} value={role} />
                ))}
              </datalist>
              <div className="grid grid-cols-2 gap-3">
                {field("city", "City", { maxLength: LOCATION_PART_MAX, error: errors.city ?? errors.location })}
                {field("country", "Country", { maxLength: LOCATION_PART_MAX })}
              </div>
              {field("skills", "Skills", { hint: "Separate with commas, e.g. React, Node.js, PostgreSQL." })}
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
