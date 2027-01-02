import { Skeleton } from "../components/skeleton";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { VideoView, useVideoPlayer } from "expo-video";
import { useRouter } from "expo-router";
import { mobileApiRequest, uploadMoment } from "../lib/auth";
import { palette } from "../components/app-ui";
type Media = "PHOTO" | "VIDEO";
type Audience = "EVERYONE" | "FRIENDS" | "MATCHES" | "HOUSEHOLD";
type Draft = { uri: string; type: Media; mime: string; name: string };
const audiences: { id: Audience; label: string; hint: string }[] = [
  { id: "EVERYONE", label: "Everyone", hint: "Public profile" },
  { id: "FRIENDS", label: "Friends", hint: "Accepted friends" },
  { id: "MATCHES", label: "Matches", hint: "Mutual matches" },
  { id: "HOUSEHOLD", label: "Household", hint: "Current household" },
];
const stickers = ["", "✨", "🪴", "☀️", "🏠", "☕", "🎧", "🐈", "🌿", "🫶"];
export default function CaptureMoment() {
  const router = useRouter();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [mic, micPermission] = useMicrophonePermissions();
  const [ready, setReady] = useState(false);
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [flash, setFlash] = useState<"on" | "off">("off");
  const [mode, setMode] = useState<Media>("PHOTO");
  const [recording, setRecording] = useState(false);
  const [working, setWorking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [caption, setCaption] = useState("");
  const [overlay, setOverlay] = useState("");
  const [sticker, setSticker] = useState("");
  const [filter, setFilter] = useState("natural");
  const [audience, setAudience] = useState<Audience | null>(null);
  const [allowSaving, setAllowSaving] = useState(false);
  const [withLocation, setWithLocation] = useState(false);
  const [location, setLocation] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [friends, setFriends] = useState(false);
  const [matches, setMatches] = useState(false);
  const [household, setHousehold] = useState(false);
  const [error, setError] = useState("");
  const [audienceState, setAudienceState] = useState<"loading" | "ready" | "failed">("loading");
  function loadAudiences() {
    setAudienceState("loading");
    Promise.all([
      mobileApiRequest<{ momentsPublic: boolean }>("/moments/settings"),
      mobileApiRequest<{ friends: unknown[] }>("/friends"),
      mobileApiRequest<{ matches: unknown[] }>("/matches"),
      mobileApiRequest<{ households: unknown[] }>("/households/me"),
    ])
      .then(([p, f, m, h]) => {
        setPrivacy(p.momentsPublic);
        setFriends(f.friends.length > 0);
        setMatches(m.matches.length > 0);
        setHousehold(h.households.length > 0);
      })
      .then(() => setAudienceState("ready"))
      .catch(() => setAudienceState("failed"));
  }
  useEffect(loadAudiences, []);
  async function gallery() {
    setError("");
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      allowsMultipleSelection: false,
      quality: 0.9,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      videoMaxDuration: 30,
    });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    const type: Media = a.type === "video" || a.mimeType?.startsWith("video/") ? "VIDEO" : "PHOTO";
    if (a.duration && type === "VIDEO" && a.duration > 30000) {
      setError("Choose a video under 30 seconds.");
      return;
    }
    if (a.fileSize && a.fileSize > (type === "VIDEO" ? 50 : 10) * 1048576) {
      setError("This media file is too large.");
      return;
    }
    const mime = a.mimeType ?? (type === "VIDEO" ? "video/mp4" : "image/jpeg");
    setDraft({
      uri: a.uri,
      type,
      mime,
      name: a.fileName ?? (type === "VIDEO" ? "moment.mp4" : "moment.jpg"),
    });
  }
  async function capture() {
    if (!camera.current || !ready) return;
    if (mode === "VIDEO" && recording) {
      camera.current.stopRecording();
      return;
    }
    if (working) return;
    setError("");
    if (mode === "PHOTO") {
      setWorking(true);
      try {
        const photo = await camera.current.takePictureAsync({ quality: 0.92, exif: false });
        if (photo?.uri)
          setDraft({ uri: photo.uri, type: "PHOTO", mime: "image/jpeg", name: "moment.jpg" });
      } catch {
        setError("Could not take that photo. Try again.");
      } finally {
        setWorking(false);
      }
      return;
    }
    if (!mic?.granted) {
      const result = await micPermission();
      if (!result.granted) {
        setError("Allow microphone access to record a video Moment.");
        return;
      }
    }
    setRecording(true);
    setWorking(true);
    try {
      const video = await camera.current.recordAsync({
        maxDuration: 30,
        maxFileSize: 50 * 1048576,
        codec: "avc1",
      });
      if (video?.uri)
        setDraft({ uri: video.uri, type: "VIDEO", mime: "video/mp4", name: "moment.mp4" });
    } catch {
      setError("Could not record that video.");
    } finally {
      setRecording(false);
      setWorking(false);
    }
  }
  const enabled: Record<Audience, boolean> = {
    EVERYONE: privacy,
    FRIENDS: friends,
    MATCHES: matches,
    HOUSEHOLD: household,
  };
  const canShare = audienceState === "ready" && audience !== null && enabled[audience];
  async function publish() {
    if (!draft || working || !audience || !canShare) return;
    if (withLocation && location.trim().length < 2) {
      setError("Enter a city or neighbourhood, or turn location off.");
      return;
    }
    setWorking(true);
    setError("");
    try {
      const id = await uploadMoment(draft.uri, draft.mime, {
        caption: caption.trim(),
        overlayText: overlay.trim(),
        sticker,
        filter,
        audience,
        allowSaving: String(allowSaving),
        locationLabel: withLocation ? location.trim() : "",
      });
      router.replace(`/stories?mine=1&momentId=${encodeURIComponent(id)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not publish this Moment.");
    } finally {
      setWorking(false);
    }
  }
  function discard() {
    Alert.alert("Discard this Moment?", "Your preview and edits will be removed.", [
      { text: "Keep editing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          setDraft(null);
          setCaption("");
          setOverlay("");
          setSticker("");
        },
      },
    ]);
  }
  if (!draft) {
    if (!permission)
      return (
        <View style={s.center}>
          <Skeleton shape="card" label="Loading camera" />
        </View>
      );
    if (!permission.granted)
      return (
        <View style={s.center}>
          <Text style={s.title}>Your moment starts here</Text>
          <Text style={s.copy}>Allow camera access or choose something from your gallery.</Text>
          <Pressable onPress={() => void requestPermission()} style={s.primary}>
            <Text style={s.buttonText}>Enable camera</Text>
          </Pressable>
          <Pressable onPress={() => void gallery()} style={s.secondary}>
            <Text style={s.buttonText}>Choose from gallery</Text>
          </Pressable>
          <Pressable onPress={() => router.back()}>
            <Text style={s.copy}>Go back</Text>
          </Pressable>
        </View>
      );
    return (
      <View style={s.camera}>
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing={facing}
          flash={flash}
          mode={mode === "PHOTO" ? "picture" : "video"}
          onCameraReady={() => setReady(true)}
        />
        <View style={s.top}>
          <Pressable onPress={() => router.back()} style={s.round}>
            <Text style={s.icon}>×</Text>
          </Pressable>
          <View style={{ flexDirection: "row", gap: 9 }}>
            <Pressable
              disabled={facing === "front" || recording}
              onPress={() => setFlash((v) => (v === "on" ? "off" : "on"))}
              style={s.round}
            >
              <Text style={s.icon}>{flash === "on" ? "ϟ" : "ϟ̸"}</Text>
            </Pressable>
            <Pressable
              disabled={recording}
              onPress={() => {
                setFacing((v) => (v === "back" ? "front" : "back"));
                setFlash("off");
              }}
              style={s.round}
            >
              <Text style={s.icon}>↻</Text>
            </Pressable>
          </View>
        </View>
        <View style={s.cameraBottom}>
          <View style={s.modes}>
            {(["PHOTO", "VIDEO"] as Media[]).map((v) => (
              <Pressable key={v} onPress={() => !recording && setMode(v)}>
                <Text style={[s.mode, mode === v && { color: palette.yellow }]}>{v}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.shutterRow}>
            <Pressable onPress={() => void gallery()} style={s.gallery}>
              <Text style={s.icon}>▧</Text>
              <Text style={s.tiny}>Gallery</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                recording ? "Stop recording" : mode === "VIDEO" ? "Start recording" : "Take photo"
              }
              disabled={!ready || (working && !recording)}
              onPress={() => void capture()}
              style={[s.shutter, recording && s.recording]}
            >
              <View style={[s.shutterCore, recording && s.stopCore]}>
                {working && !recording ? <ActivityIndicator color="#080808" /> : null}
              </View>
            </Pressable>
            <Text style={s.tiny}>
              {recording ? "Tap to stop" : mode === "VIDEO" ? "Up to 30 sec" : ""}
            </Text>
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={s.compose}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={s.composeTop}>
        <Pressable onPress={discard} style={s.round}>
          <Text style={s.icon}>×</Text>
        </Pressable>
        <Text style={s.sectionTitle}>Preview your Moment</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
        <View style={s.preview}>
          {draft.type === "PHOTO" ? (
            <Image source={{ uri: draft.uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
          ) : (
            <PreviewVideo uri={draft.uri} />
          )}
          {overlay ? <Text style={s.overlay}>{overlay}</Text> : null}
          {sticker ? <Text style={s.sticker}>{sticker}</Text> : null}
        </View>
        <View style={s.filters}>
          {[
            { id: "natural", label: "Natural" },
            { id: "warm", label: "Warm" },
            { id: "mono", label: "Noir" },
          ].map((f) => (
            <Pressable
              key={f.id}
              onPress={() => setFilter(f.id)}
              style={[s.filter, filter === f.id && s.filterOn]}
            >
              <Text style={s.copy}>{f.label}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          accessibilityLabel="Moment caption"
          value={caption}
          onChangeText={setCaption}
          maxLength={500}
          multiline
          placeholder="Add a caption…"
          placeholderTextColor="#888"
          style={[s.input, { height: 76 }]}
        />
        <TextInput
          accessibilityLabel="Text on media"
          value={overlay}
          onChangeText={setOverlay}
          maxLength={80}
          placeholder="Add text on your Moment"
          placeholderTextColor="#888"
          style={s.input}
        />
        <Text style={s.label}>Sticker or emoji</Text>
        <ScrollView horizontal contentContainerStyle={s.stickerRow}>
          {stickers.map((v, i) => (
            <Pressable
              key={i}
              onPress={() => setSticker(v)}
              style={[s.stickerBtn, sticker === v && s.filterOn]}
            >
              <Text style={s.copy}>{v || "−"}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={s.label}>Who can see this Moment?</Text>
        {audiences.map((a) => (
          <Pressable
            key={a.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: audience === a.id, disabled: !enabled[a.id] || working }}
            disabled={!enabled[a.id] || working}
            onPress={() => setAudience(a.id)}
            style={[
              s.audience,
              audience === a.id && s.audienceOn,
              !enabled[a.id] && { opacity: 0.45 },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={s.copy}>{a.label}</Text>
              <Text style={s.tiny}>
                {enabled[a.id]
                  ? a.hint
                  : a.id === "EVERYONE"
                    ? "Enable on your profile"
                    : a.id === "HOUSEHOLD"
                      ? "Set up a household first"
                      : `No ${a.label.toLowerCase()} yet`}
              </Text>
            </View>
            <Text style={s.copy}>{audience === a.id ? "●" : "○"}</Text>
          </Pressable>
        ))}
        <View style={s.toggle}>
          <View style={{ flex: 1 }}>
            <Text style={s.copy}>Allow others to save</Text>
            <Text style={s.tiny}>They can keep a private copy.</Text>
          </View>
          <Switch value={allowSaving} onValueChange={setAllowSaving} />
        </View>
        <View style={s.toggle}>
          <View style={{ flex: 1 }}>
            <Text style={s.copy}>Add approximate location</Text>
            <Text style={s.tiny}>City or neighbourhood only; no GPS.</Text>
          </View>
          <Switch value={withLocation} onValueChange={setWithLocation} />
        </View>
        {withLocation ? (
          <TextInput
            accessibilityLabel="City or neighbourhood"
            value={location}
            onChangeText={setLocation}
            placeholder="City or neighbourhood"
            placeholderTextColor="#888"
            style={s.input}
          />
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        ) : null}
        {audienceState === "failed" ? (
          <Pressable accessibilityRole="button" onPress={loadAudiences}>
            <Text style={s.copy}>Couldn’t load audiences. Tap to retry.</Text>
          </Pressable>
        ) : !canShare ? (
          <Text style={s.copy}>
            {audienceState === "loading"
              ? "Checking audiences…"
              : Object.values(enabled).some(Boolean)
                ? "Select who can see your Moment before sharing."
                : "Add a friend, match with someone, join a household or enable public Moments in Profile."}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={working || !canShare}
          onPress={() => void publish()}
          style={[s.primary, !canShare && { opacity: 0.55 }]}
        >
          {working ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.buttonText}>Share Moment →</Text>
          )}
        </Pressable>
        <Text style={s.tiny}>Private media · expires after 24 hours</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
function PreviewVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return (
    <VideoView player={player} contentFit="cover" nativeControls style={StyleSheet.absoluteFill} />
  );
}
const s = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    padding: 26,
    backgroundColor: palette.background,
  },
  camera: { flex: 1, backgroundColor: "#000" },
  cameraBottom: {
    position: "absolute",
    bottom: 35,
    left: 0,
    right: 0,
    alignItems: "center",
    gap: 18,
  },
  top: {
    position: "absolute",
    top: 54,
    left: 18,
    right: 18,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  round: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,.65)",
  },
  icon: { color: "#fff", fontSize: 24 },
  modes: { flexDirection: "row", gap: 25 },
  mode: { color: "#aaa", fontSize: 11, fontWeight: "900" },
  shutterRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  gallery: { width: 72, alignItems: "center" },
  tiny: { color: palette.muted, fontSize: 9 },
  shutter: {
    width: 82,
    height: 82,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: "#fff",
    borderRadius: 42,
  },
  recording: { borderColor: "#ff5263" },
  shutterCore: {
    width: 64,
    height: 64,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 32,
    backgroundColor: "#fff",
  },
  stopCore: { width: 27, height: 27, borderRadius: 7, backgroundColor: "#ff5263" },
  compose: { flex: 1, backgroundColor: palette.background },
  composeTop: {
    height: 72,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  sectionTitle: { color: palette.white, fontSize: 15, fontWeight: "900" },
  content: { gap: 12, padding: 16, paddingBottom: 34 },
  preview: { height: 350, overflow: "hidden", borderRadius: 20, backgroundColor: "#18181d" },
  overlay: {
    position: "absolute",
    top: "42%",
    left: 15,
    right: 15,
    color: "#fff",
    fontSize: 25,
    fontWeight: "900",
    textAlign: "center",
    textShadowColor: "#000",
    textShadowRadius: 7,
  },
  sticker: { position: "absolute", right: 18, bottom: 18, fontSize: 40 },
  filters: { flexDirection: "row", justifyContent: "center", gap: 8 },
  filter: { padding: 9, borderRadius: 99, backgroundColor: palette.card },
  filterOn: { borderWidth: 1, borderColor: palette.blueLight },
  input: {
    minHeight: 45,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 13,
    color: palette.white,
    backgroundColor: palette.card,
  },
  label: { color: palette.white, fontSize: 12, fontWeight: "800" },
  stickerRow: { gap: 8 },
  stickerBtn: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  audience: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 14,
    backgroundColor: palette.card,
  },
  audienceOn: { borderColor: palette.blueLight },
  copy: { color: palette.white, fontSize: 11, fontWeight: "700" },
  toggle: {
    minHeight: 55,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 14,
  },
  primary: {
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: palette.blue,
  },
  secondary: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 14,
  },
  buttonText: { color: "#fff", fontWeight: "900" },
  title: { color: palette.white, fontSize: 23, fontWeight: "900" },
  error: { color: palette.danger, fontSize: 11, textAlign: "center" },
});
