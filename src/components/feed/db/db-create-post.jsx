"use client";

// DB-backed composer (Milestone 11; media added in Milestone 17). Writes a real
// post via createPostAction and reports it back so the feed can prepend it.
// Supports attaching images (uploaded to storage via /api/uploads), GIFs (Tenor)
// and emoji (full emoji-mart set). Hashtags in the text become the post's tags. Every
// post is stored as Post.type = "TEXT" (the explicit type picker was removed).
// Logged out (`user` is null) people can write, but posting or attaching media
// opens the sign-up prompt; what they wrote stays in the box.
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { ImagePlus, ListChecks, Loader2, Plus, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { composerButton } from "@/components/feed/composer-button";
import { EmojiPicker } from "@/components/feed/emoji-picker";
import { GifPicker } from "@/components/feed/gif-picker";
import { useViewerAuth } from "@/components/providers/interactions-provider";
import { UserAvatar } from "@/components/shared/user-avatar";
import { attempt } from "@/lib/attempt";
import { cn } from "@/lib/utils";
import { COMPOSE_HASH, focusComposer } from "@/lib/compose";
import { LIMITS } from "@/lib/validation";
import { checkUploadFile, mediaKind } from "@/lib/media";
import { createPostAction } from "@/app/actions";

let mediaSeq = 0;
const nextMediaId = () => `m${++mediaSeq}-${Date.now()}`;

export function DbCreatePost({ user, onCreated }) {
  const { promptSignup } = useViewerAuth();
  const [content, setContent] = useState("");
  // Each item: { id, kind: "image"|"gif", status: "uploading"|"ready",
  //   url: string|null (remote, when ready), preview: string (blob or remote) }
  const [media, setMedia] = useState([]);
  // Poll (Milestone 19): null when off, otherwise an array of option strings
  // (starts with two empty options). Mutually exclusive with media.
  const [pollOptions, setPollOptions] = useState(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const id = useId();

  // Arrived through the left panel's Post button on another page.
  useEffect(() => {
    if (window.location.hash !== COMPOSE_HASH) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    focusComposer();
  }, []);

  const length = content.trim().length;
  const tooLong = length > LIMITS.postLength;
  const readyMedia = media.filter((m) => m.status === "ready");
  const uploading = media.some((m) => m.status === "uploading");
  // A poll is valid once at least minPollOptions options have text.
  const pollActive = pollOptions !== null;
  const filledPollOptions = pollOptions?.filter((o) => o.trim().length > 0) ?? [];
  const pollReady = pollActive && filledPollOptions.length >= LIMITS.minPollOptions;
  const canPost =
    (length > 0 || readyMedia.length > 0 || pollReady) && !tooLong && !pending && !uploading;
  // A post carries EITHER up to maxImages images/GIFs OR a single video OR a
  // poll — media and polls are mutually exclusive.
  const hasVideo = media.some((m) => m.kind === "video");
  const imageCount = media.filter((m) => m.kind !== "video").length;
  const canAddImage = !pollActive && !hasVideo && imageCount < LIMITS.maxImages;
  const canAddVideo = !pollActive && media.length === 0;
  const canAddPoll = media.length === 0;

  // Revoke any object-URL previews still around when the composer unmounts.
  const mediaRef = useRef(media);
  useEffect(() => {
    mediaRef.current = media;
  }, [media]);
  useEffect(
    () => () =>
      mediaRef.current.forEach((m) => {
        if (m.preview?.startsWith("blob:")) URL.revokeObjectURL(m.preview);
      }),
    []
  );

  function updateItem(itemId, patch) {
    setMedia((current) => current.map((m) => (m.id === itemId ? { ...m, ...patch } : m)));
  }

  function removeItem(itemId) {
    setMedia((current) => {
      const removed = current.find((m) => m.id === itemId);
      if (removed?.preview?.startsWith("blob:")) {
        URL.revokeObjectURL(removed.preview);
      }
      return current.filter((m) => m.id !== itemId);
    });
    textareaRef.current?.focus();
  }

  async function uploadOne(file, kind) {
    const itemId = nextMediaId();
    const preview = URL.createObjectURL(file);
    setMedia((current) => [
      ...current,
      { id: itemId, kind, status: "uploading", url: null, preview },
    ]);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error?.message || "Upload failed.");
      updateItem(itemId, { status: "ready", url: data.url });
    } catch (err) {
      removeItem(itemId);
      setError(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  function handleFiles(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = ""; // allow picking the same file again
    setError("");
    // Decide against a running snapshot so a multi-file pick stays consistent.
    let imagesRoom = hasVideo ? 0 : LIMITS.maxImages - imageCount;
    let videoTaken = hasVideo;
    let anyAttached = media.length > 0;
    for (const file of files) {
      const problem = checkUploadFile({ type: file.type, size: file.size });
      if (problem) {
        setError(problem);
        continue;
      }
      const kind = mediaKind(file.type); // "image" | "video"
      if (kind === "video") {
        if (anyAttached || videoTaken) {
          setError("A video can't be combined with other media.");
          continue;
        }
        videoTaken = true;
        anyAttached = true;
        uploadOne(file, "video");
      } else {
        if (videoTaken) {
          setError("Remove the video to add images.");
          continue;
        }
        if (imagesRoom <= 0) {
          setError(`You can attach up to ${LIMITS.maxImages} images.`);
          continue;
        }
        imagesRoom -= 1;
        anyAttached = true;
        uploadOne(file, "image");
      }
    }
  }

  function addGif(url) {
    setError("");
    if (hasVideo) {
      setError("Remove the video to add a GIF.");
      return;
    }
    if (imageCount >= LIMITS.maxImages) {
      setError(`You can attach up to ${LIMITS.maxImages} items.`);
      return;
    }
    setMedia((current) => [
      ...current,
      { id: nextMediaId(), kind: "gif", status: "ready", url, preview: url },
    ]);
  }

  // Insert an emoji at the caret (or over the selection), then restore focus.
  function insertEmoji(emoji) {
    const field = textareaRef.current;
    const start = field?.selectionStart ?? content.length;
    const end = field?.selectionEnd ?? content.length;
    setContent(content.slice(0, start) + emoji + content.slice(end));
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  // Poll editing (Milestone 19). Toggling on starts with two empty options;
  // toggling off clears them. Options can be added up to maxPollOptions.
  function togglePoll() {
    setError("");
    setPollOptions((current) => (current === null ? ["", ""] : null));
  }

  function updatePollOption(index, value) {
    setError("");
    setPollOptions((current) => current.map((o, i) => (i === index ? value : o)));
  }

  function addPollOption() {
    setPollOptions((current) =>
      current.length < LIMITS.maxPollOptions ? [...current, ""] : current
    );
  }

  function removePollOption(index) {
    setPollOptions((current) => current.filter((_, i) => i !== index));
  }

  function submit(event) {
    event.preventDefault();
    if (!canPost) return;
    if (!user) {
      promptSignup("share your post");
      return;
    }
    setError("");
    const images = pollActive ? [] : readyMedia.map((m) => m.url).filter(Boolean);
    const poll = pollActive ? { options: filledPollOptions } : undefined;
    startTransition(async () => {
      const res = await attempt(createPostAction({ content, images, type: "TEXT", poll }));
      if (res.ok) {
        onCreated?.(res.data);
        setContent("");
        setPollOptions(null);
        setMedia((current) => {
          current.forEach((m) => {
            if (m.preview?.startsWith("blob:")) URL.revokeObjectURL(m.preview);
          });
          return [];
        });
        textareaRef.current?.focus();
      } else {
        setError(res.error?.message ?? "Could not publish your post.");
      }
    });
  }

  return (
    <Card className="gap-0 px-4 py-3">
      <form onSubmit={submit} noValidate aria-label="Create a post">
        <div className="flex items-start gap-3">
          <UserAvatar user={user} className="size-11" />
          <div className="min-w-0 flex-1">
            <label htmlFor={`${id}-content`} className="sr-only">
              Write a post
            </label>
            <Textarea
              ref={textareaRef}
              id={`${id}-content`}
              data-composer
              rows={1}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setError("");
              }}
              placeholder="What are you building?"
              aria-invalid={tooLong || undefined}
              className="min-h-11 resize-none rounded-none border-0 bg-transparent px-0 py-2.5 text-[17px] shadow-none focus-visible:ring-0 aria-invalid:ring-0 md:text-[17px] dark:bg-transparent"
            />

            {media.length > 0 && (
              <ul
                aria-label="Attached media"
                className={cn("mt-2 grid gap-2", media.length > 1 && "grid-cols-2")}
              >
                {media.map((m) => (
                  <li key={m.id} className="relative overflow-hidden rounded-2xl bg-muted">
                    {m.kind === "video" ? (
                      <video
                        src={m.preview}
                        controls
                        preload="metadata"
                        className={cn(
                          "w-full bg-muted object-contain",
                          media.length > 1 ? "aspect-square" : "max-h-80",
                          m.status === "uploading" && "opacity-60"
                        )}
                      />
                    ) : (
                      <>
                        {/* Local preview or remote URL; next/image can't optimise either here. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={m.preview}
                          alt={m.kind === "gif" ? "GIF to post" : "Image to post"}
                          className={cn(
                            "w-full object-cover",
                            media.length > 1 ? "aspect-square" : "max-h-80",
                            m.status === "uploading" && "opacity-60"
                          )}
                        />
                      </>
                    )}
                    {m.status === "uploading" && (
                      <span className="absolute inset-0 flex items-center justify-center">
                        <Loader2 className="size-6 animate-spin text-foreground/80" />
                      </span>
                    )}
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="secondary"
                      className="absolute top-2 right-2 rounded-full bg-background/80 backdrop-blur"
                      aria-label="Remove attachment"
                      onClick={() => removeItem(m.id)}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            {pollActive && (
              <div className="mt-3 space-y-2" aria-label="Poll options">
                {pollOptions.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <label htmlFor={`${id}-poll-${index}`} className="sr-only">
                      {`Option ${index + 1}`}
                    </label>
                    <Input
                      id={`${id}-poll-${index}`}
                      value={option}
                      onChange={(e) => updatePollOption(index, e.target.value)}
                      maxLength={LIMITS.pollOptionLength}
                      placeholder={`Option ${index + 1}`}
                      className="rounded-full"
                    />
                    {pollOptions.length > LIMITS.minPollOptions && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="shrink-0 rounded-full text-muted-foreground"
                        aria-label={`Remove option ${index + 1}`}
                        onClick={() => removePollOption(index)}
                      >
                        <X />
                      </Button>
                    )}
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  {pollOptions.length < LIMITS.maxPollOptions ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="rounded-full text-brand-soft-foreground hover:bg-brand-soft"
                      onClick={addPollOption}
                    >
                      <Plus />
                      Add option
                    </Button>
                  ) : (
                    <span />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-full text-muted-foreground"
                    onClick={togglePoll}
                  >
                    Remove poll
                  </Button>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-1 text-xs text-destructive">
                {error}
              </p>
            )}

            <div className="@container mt-1 max-[22rem]:-ml-14">
            <div className="-ml-2 flex flex-wrap items-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFiles}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFiles}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                className={composerButton}
                aria-label="Add images"
                title="Add images"
                disabled={!canAddImage}
                onClick={() => (user ? fileInputRef.current?.click() : promptSignup("add images"))}
              >
                <ImagePlus />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                className={composerButton}
                aria-label="Add a video"
                title="Add a video"
                disabled={!canAddVideo}
                onClick={() => (user ? videoInputRef.current?.click() : promptSignup("add a video"))}
              >
                <Video />
              </Button>
              <GifPicker
                onPick={addGif}
                disabled={!canAddImage}
                onBlocked={user ? undefined : () => promptSignup("add a GIF")}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                className={composerButton}
                aria-label={pollActive ? "Remove poll" : "Add a poll"}
                title={pollActive ? "Remove poll" : "Add a poll"}
                aria-pressed={pollActive}
                disabled={!canAddPoll}
                onClick={togglePoll}
              >
                <ListChecks />
              </Button>
              <EmojiPicker onPick={insertEmoji} />

              <div className="ml-auto flex items-center gap-3">
                <p
                  className={cn(
                    "text-xs tabular-nums text-muted-foreground",
                    !length && "sr-only",
                    !tooLong && "@max-xs:sr-only",
                    tooLong && "text-destructive"
                  )}
                >
                  {length}/{LIMITS.postLength}
                </p>
                <Button
                  type="submit"
                  className="h-9 rounded-full px-5 text-sm font-bold disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                  disabled={!canPost}
                >
                  {pending ? "Posting…" : "Post"}
                </Button>
              </div>
            </div>
            </div>
          </div>
        </div>
      </form>
    </Card>
  );
}
