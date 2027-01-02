"use client";

import React, { useState } from "react";
import { Volume2, VolumeX, Check, Bell } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { useOrderEvents } from "@/hooks/use-order-events";
import { soundManager } from "@/lib/order-audio";

type SoundKind = "new" | "customer_cancel" | "admin_cancel";

export function OrderAudioControl() {
  const {
    audioSettings,
    isAudioUnlocked,
    toggleSound,
    setAudioSettings,
  } = useOrderEvents();

  const [playingKind, setPlayingKind] = useState<SoundKind | null>(null);

  const volumePercent = Math.round(audioSettings.volume * 100);

  const handlePreview = async (kind: SoundKind) => {
    setPlayingKind(kind);
    await soundManager.unlock();
    if (kind === "new") {
      await soundManager.playOrderChime({ enabled: true });
    } else if (kind === "customer_cancel") {
      await soundManager.playCustomerCancelChime({ enabled: true });
    } else {
      await soundManager.playAdminCancelChime({ enabled: true });
    }
    setTimeout(() => {
      setPlayingKind((cur) => (cur === kind ? null : cur));
    }, 1400);
  };

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="relative h-8 gap-1.5 px-2.5 text-xs font-medium cursor-pointer"
          />
        }
      >
        {audioSettings.enabled ? (
          <>
            <span className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <Volume2 className="size-3.5 text-emerald-700" />
            <span className="hidden md:inline">Order Chimes</span>
          </>
        ) : (
          <>
            <VolumeX className="size-3.5 text-muted-foreground" />
            <span className="text-muted-foreground hidden md:inline">Chimes Muted</span>
          </>
        )}
      </PopoverTrigger>

      <PopoverContent align="end" side="bottom" sideOffset={8} className="w-80 p-4">
        <PopoverHeader className="pb-2.5 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-md bg-neutral-100 text-neutral-800 border border-neutral-200">
                <Bell className="size-3.5" />
              </div>
              <div>
                <PopoverTitle className="font-semibold text-sm">Order Sound Alerts</PopoverTitle>
                <p className="text-[11px] text-muted-foreground">2x chime for new &amp; cancelled orders</p>
              </div>
            </div>
            <Badge
              variant={audioSettings.enabled ? "default" : "secondary"}
              className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0 ${
                audioSettings.enabled ? "bg-emerald-600 text-white" : ""
              }`}
            >
              {audioSettings.enabled ? "On" : "Off"}
            </Badge>
          </div>
        </PopoverHeader>

        <div className="flex flex-col gap-3.5 pt-3 text-xs">
          {/* Simple On / Off Toggle */}
          <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-3">
            <div className="space-y-0.5">
              <div className="font-medium text-foreground">Sound Alerts</div>
              <p className="text-[11px] text-muted-foreground">
                Plays distinct chimes for new orders &amp; cancellations
              </p>
            </div>
            <Switch
              checked={audioSettings.enabled}
              onCheckedChange={toggleSound}
              size="sm"
            />
          </div>

          {/* Volume Preset Selector */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
              <span>Volume</span>
              <span className="font-mono text-foreground">{volumePercent}%</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: "Quiet", value: 0.4, match: (v: number) => v < 0.55 },
                { label: "Medium", value: 0.75, match: (v: number) => v >= 0.55 && v < 0.92 },
                { label: "Loud", value: 1.0, match: (v: number) => v >= 0.92 },
              ].map((lvl) => {
                const isSelected = lvl.match(audioSettings.volume);
                return (
                  <Button
                    key={lvl.label}
                    type="button"
                    variant={isSelected ? "default" : "outline"}
                    size="xs"
                    onClick={() => setAudioSettings({ volume: lvl.value })}
                    className="h-7 text-[11px] cursor-pointer"
                  >
                    {isSelected && <Check className="size-3 mr-1" />}
                    {lvl.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Quick Sound Previews */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">Preview Sounds</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { kind: "new", label: "New Order" },
                  { kind: "customer_cancel", label: "Cust. Cancel" },
                  { kind: "admin_cancel", label: "Admin Cancel" },
                ] as const
              ).map((item) => {
                const isPlaying = playingKind === item.kind;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => void handlePreview(item.kind)}
                    className={`h-8 rounded-lg border px-2 flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      isPlaying
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : "border-border bg-white text-neutral-700 hover:bg-neutral-50"
                    }`}
                  >
                    <Volume2
                      className={`size-3 shrink-0 ${
                        isPlaying ? "text-emerald-700 animate-pulse" : "text-neutral-500"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status Footer */}
          <div className="pt-2 border-t border-border flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Kitchen Alert Sound</span>
            <span>
              {isAudioUnlocked ? (
                <span className="text-emerald-700 font-medium">Ready</span>
              ) : (
                <span className="text-amber-700 font-medium">Tap anywhere to enable</span>
              )}
            </span>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
