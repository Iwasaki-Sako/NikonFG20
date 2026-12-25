#!/usr/bin/env bash
# Installe l'APK sur un émulateur, ouvre l'appli et crée un album.
set -u
apk=$1; id=io.github.iwasakisako.posemetre
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$(ls -d "$ANDROID_HOME"/cmdline-tools/* | sort -V | tail -1)/bin:$PATH"
export ANDROID_AVD_HOME="$HOME/.android/avd"; mkdir -p "$ANDROID_AVD_HOME"
image='system-images;android-35;google_apis;x86_64'
echec() {
  journal=$(tail -3 /tmp/emu.log 2>/dev/null; timeout 15 adb logcat -d 2>/dev/null | grep -E 'AndroidRuntime|Capacitor|chromium.*(Error|Uncaught)' | tail -12)
  vu=$(grep -oE '(text|content-desc)="[^"]+"' /tmp/ecran.xml 2>/dev/null | head -25 | tr '\n' ' ')
  msg=$(printf '%s\nVu : %s\n%s' "$1" "$vu" "$journal" | sed ':a;N;$!ba;s/%/%25/g;s/\n/%0A/g')
  echo "::error::$msg"; timeout 10 adb emu kill >/dev/null 2>&1; exit 1
}
sudo chmod 666 /dev/kvm 2>/dev/null
yes 2>/dev/null | sdkmanager "$image" emulator platform-tools >/dev/null || echec "image Android indisponible"
echo no | avdmanager create avd -n essai -k "$image" --force >/dev/null || echec "création de l'émulateur"
emulator -avd essai -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -camera-back emulated >/tmp/emu.log 2>&1 &
timeout 120 adb wait-for-device || echec "émulateur muet"
for _ in $(seq 100); do [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; sleep 3; done
[ "$(timeout 10 adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] || echec "l'émulateur ne démarre pas"
# écran externe du Galaxy Z Fold 5 : 904 x 2316, soit 344 x 882 dp
adb shell wm size 904x2316; adb shell wm density 420; sleep 3
adb shell input keyevent 82; adb shell settings put global window_animation_scale 0

etat() { # hauteur de l'appli, clavier, position des éléments utiles
  timeout 20 adb shell uiautomator dump /sdcard/e.xml >/dev/null 2>&1; adb pull /sdcard/e.xml /tmp/ecran.xml >/dev/null 2>&1
  pos=$(python3 - <<'PY'
import re
s=open('/tmp/ecran.xml',encoding='utf-8').read()
for n in re.findall(r'<node[^>]*>',s):
    t=re.search(r' text="([^"]*)"',n)[1]; c=re.search(r'class="([^"]*)"',n)[1]; b=re.search(r'bounds="([^"]*)"',n)[1]
    if c.endswith('WebView') or t in('Sauvegarder','Nouvel album','Mes albums','Choisir la pellicule') or 'navigationBar' in n: print(c.split('.')[-1],t[:20],b,end=' ; ')
PY
)
  ime=$(adb shell dumpsys input_method | grep -oE 'mInputShown=[a-z]+' | head -1)
  sources=$(adb shell dumpsys window | grep -E 'InsetsSource .*(ime|navigationBars|statusBars)' | sort -u | head -4 | tr -s ' ' | tr '\n' ' ' | tr -d '\r')
  echo "::notice::[$1] $ime | $pos | $sources"
}
voir() { # attend un texte à l'écran (ou échoue)
  for _ in $(seq 12); do
    timeout 20 adb shell uiautomator dump /sdcard/e.xml >/dev/null 2>&1 && adb pull /sdcard/e.xml /tmp/ecran.xml >/dev/null 2>&1
    grep -q "$1" /tmp/ecran.xml 2>/dev/null && return 0
    # boîtes « l'appli système ne répond pas » de l'émulateur
    grep -q 'aerr_wait' /tmp/ecran.xml 2>/dev/null && adb shell input keyevent 66
    sleep 2
  done
  echec "introuvable à l'écran : $1"
}
toucher() {
  voir "$1"
  read -r x y < <(python3 - "$1" <<'PY'
import re,sys
s=open('/tmp/ecran.xml',encoding='utf-8').read()
for n in reversed(re.findall(r'<node[^>]*>',s)):
    if sys.argv[1] in n:
        a,b,c,d=map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups())
        if c>a and d>b: print((a+c)//2,(b+d)//2); break
PY
)
  adb shell input tap "$x" "$y"; sleep 1
}
adb install -r "$apk" || echec "installation refusée"
adb shell am start -W -n "$id/.MainActivity" || echec "lancement refusé"
voir 'Mes albums'; etat accueil
toucher 'Nouvel album'
voir 'Nom de l'; sleep 2; etat nom
toucher 'Choisir la pellicule'
toucher 'Ilford HP5'
voir 'Importer une photo'; etat photo
adb shell pm grant "$id" android.permission.CAMERA
toucher 'Prendre une photo'; sleep 5
devant=$(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | tr -d '\r')
echo "$devant" | grep -qi camera || echec "l'appareil photo ne s'ouvre pas : $devant"
for _ in 1 2 3 4; do
  adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -q "$id" && break
  adb shell input keyevent 4; sleep 2
done
voir 'Importer une photo'
# bouton retour : l'album, puis la liste
adb shell input keyevent 4; voir 'Nouvelle vue'
adb shell input keyevent 4; voir 'Mes albums'
# fermeture complète : l'album est conservé
adb shell am force-stop "$id"; adb shell am start -W -n "$id/.MainActivity" >/dev/null
voir 'Album du'; etat relance
# partage de la sauvegarde
toucher 'Sauvegarder'; sleep 4; etat partage
adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -qiE 'chooser|resolver|intentresolver' || echec "le menu de partage ne s'ouvre pas"
echo "::notice::Essai réussi : ouverture, album, appareil photo, bouton retour, conservation, partage."
timeout 10 adb emu kill >/dev/null 2>&1; exit 0
