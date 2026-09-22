import { zodResolver } from "@hookform/resolvers/zod";
import { authSchemas } from "@inventory/shared";
import type { ProfilePatchInput } from "@inventory/shared";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { useUpdateProfile } from "../hooks";

export function DisplayNameForm({ displayName }: { displayName: string }) {
  const updateProfile = useUpdateProfile();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfilePatchInput>({
    resolver: zodResolver(authSchemas.profilePatchSchema),
    defaultValues: { displayName },
    mode: "onTouched",
  });

  const onSubmit = handleSubmit((input) => {
    updateProfile.mutate(input, {
      onSuccess: (user) => {
        reset({ displayName: user.displayName });
        toast.success("Display name updated.");
      },
      onError: () => toast.error("Could not update your display name. Please try again."),
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1.5" noValidate>
      <Label htmlFor="displayName">Display name</Label>
      <div className="flex gap-2">
        <Input id="displayName" autoComplete="name" {...register("displayName")} />
        <Button type="submit" disabled={!isDirty} loading={updateProfile.isPending}>
          Save
        </Button>
      </div>
      {errors.displayName && <p className="text-sm text-destructive">{errors.displayName.message}</p>}
    </form>
  );
}
