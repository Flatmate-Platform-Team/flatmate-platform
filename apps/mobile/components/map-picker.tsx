import { useRef, useState } from "react";
import { View, Text, Image, Pressable, StyleSheet, Linking, Keyboard } from "react-native";
import * as Location from "expo-location";
import { startMap, moveMap, zoomMap, pinText, visibleTiles } from "@flatmate/shared";
import { palette } from "./app-ui";
const height = 276;
export function MapPicker({
  pin,
  city,
  onChange,
}: {
  pin: string;
  city: string;
  onChange: (value: string) => void;
}) {
  const [view, setView] = useState(() => startMap(pin, city));
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const start = useRef({ x: 0, y: 0 });
  async function locate() {
    setNote("Finding location…");
    try {
      const granted = await Location.requestForegroundPermissionsAsync();
      if (!granted.granted) throw Error();
      const { coords } = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setView({ lat: coords.latitude, lon: coords.longitude, zoom: 18 });
      setNote("");
    } catch {
      setNote("Location unavailable. Move the map manually.");
    }
  }
  function button(text: string, action: () => void, primary = false) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={text === "+" ? "Zoom in" : text === "−" ? "Zoom out" : text}
        style={[s.button, primary && { backgroundColor: palette.blue }]}
        onPress={action}
      >
        <Text style={s.label}>{text}</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.label}>Property location</Text>
      <Text style={s.copy}>
        Only you can see the exact pin. Other people see the approximate area.
      </Text>
      {!open ? (
        <View style={s.row}>
          {button(pin ? "Edit saved pin" : "＋ Pin on map", () => {
            Keyboard.dismiss();
            setView(startMap(pin, city));
            setOpen(true);
            setNote("");
          })}
          {pin ? button("Remove pin", () => onChange("")) : null}
        </View>
      ) : (
        <>
          <Text style={s.copy}>
            Drag the map or tap a building to center the pin. Zoom in for precision.
          </Text>
          <View style={s.frame} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
            <View
              style={StyleSheet.absoluteFill}
              onStartShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => {
                start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
              }}
              onResponderMove={(e) =>
                setDrag({
                  x: e.nativeEvent.pageX - start.current.x,
                  y: e.nativeEvent.pageY - start.current.y,
                })
              }
              onResponderTerminate={() => setDrag({ x: 0, y: 0 })}
              onResponderRelease={(e) => {
                const t = e.nativeEvent,
                  dx = t.pageX - start.current.x,
                  dy = t.pageY - start.current.y;
                setView(
                  Math.hypot(dx, dy) < 5
                    ? moveMap(view, t.locationX - width / 2, t.locationY - height / 2)
                    : moveMap(view, -dx, -dy),
                );
                setDrag({ x: 0, y: 0 });
                setNote("");
              }}
            >
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                {width > 0 &&
                  visibleTiles(view, width, height).map((t) => (
                    <Image
                      key={t.key}
                      source={{
                        uri: t.src,
                        headers: {
                          "User-Agent": "Flattik/0.1 (app.flattik.mobile; flattik.app@gmail.com)",
                        },
                      }}
                      fadeDuration={0}
                      onError={() => setNote("Map unavailable. Check your connection or zoom out.")}
                      style={{
                        position: "absolute",
                        width: 256,
                        height: 256,
                        left: t.left + drag.x,
                        top: t.top + drag.y,
                      }}
                    />
                  ))}
                <View style={s.pin} />
              </View>
            </View>
            <Pressable
              accessibilityRole="link"
              style={s.credit}
              onPress={() =>
                void Linking.openURL("https://www.openstreetmap.org/copyright").catch(() =>
                  setNote("Could not open map credits."),
                )
              }
            >
              <Text style={{ fontSize: 11, color: "#101010" }}>© OpenStreetMap contributors</Text>
            </Pressable>
          </View>
          <View style={s.row}>
            {button("+", () => {
              setNote("");
              setView(zoomMap(view, 1));
            })}
            {button("−", () => {
              setNote("");
              setView(zoomMap(view, -1));
            })}
            {button("Use my location", () => void locate())}
          </View>
          {note ? <Text style={s.copy}>{note}</Text> : null}
          <View style={s.row}>
            {button(
              "Use this pin",
              () => {
                onChange(pinText(view));
                setOpen(false);
              },
              true,
            )}
            {button("Cancel", () => setOpen(false))}
          </View>
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    backgroundColor: "#252839",
    borderRadius: 14,
  },
  label: { color: "#fff", fontSize: 14, fontWeight: "700" },
  copy: { color: "#c8cad7", lineHeight: 19, fontSize: 13 },
  frame: { height, overflow: "hidden", borderRadius: 16, backgroundColor: "#242533" },
  credit: { position: "absolute", bottom: 0, right: 0, padding: 5, backgroundColor: "white" },
  pin: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: 28,
    height: 28,
    marginLeft: -14,
    marginTop: -34,
    borderRadius: 14,
    borderBottomLeftRadius: 0,
    transform: [{ rotate: "-45deg" }],
    backgroundColor: palette.blue,
    borderWidth: 4,
    borderColor: "white",
  },
});
