"""Signe un APK (APK Signature Scheme v2, RSA + SHA-256), sans outils Android.
Usage : signer-apk.py entree.apk sortie.apk cle.pem certificat.pem
Format : https://source.android.com/docs/security/features/apksigning/v2
La sortie est contrôlée par l'outil officiel apksigner dans GitHub Actions."""
import hashlib, struct, subprocess, sys

entree, sortie, cle, cert = sys.argv[1:5]
u32 = lambda n: struct.pack('<I', n)
u64 = lambda n: struct.pack('<Q', n)
lp = lambda b: u32(len(b)) + b
RSA_SHA256 = 0x0103


def openssl(*args, data=None):
    return subprocess.run(['openssl', *args], input=data, stdout=subprocess.PIPE, check=True).stdout


apk = open(entree, 'rb').read()
fin = apk.rfind(b'PK\x05\x06')
taille_cd, debut_cd = struct.unpack_from('<II', apk, fin + 12)
assert fin >= 0 and debut_cd + taille_cd == fin, 'fichier APK inattendu'
assert apk[debut_cd - 16:debut_cd] != b'APK Sig Block 42', 'APK déjà signé'

morceaux = []
for partie in (apk[:debut_cd], apk[debut_cd:fin], apk[fin:]):
    for i in range(0, len(partie), 1 << 20):
        m = partie[i:i + (1 << 20)]
        morceaux.append(hashlib.sha256(b'\xa5' + u32(len(m)) + m).digest())
empreinte = hashlib.sha256(b'\x5a' + u32(len(morceaux)) + b''.join(morceaux)).digest()

der = openssl('x509', '-in', cert, '-outform', 'DER')
pub = openssl('pkey', '-in', cle, '-pubout', '-outform', 'DER')
signe = lp(lp(u32(RSA_SHA256) + lp(empreinte))) + lp(lp(der)) + lp(b'')
signature = openssl('dgst', '-sha256', '-sign', cle, data=signe)
signataire = lp(signe) + lp(lp(u32(RSA_SHA256) + lp(signature))) + lp(pub)
valeur = u32(0x7109871A) + lp(lp(signataire))
paires = u64(len(valeur)) + valeur
taille = u64(len(paires) + 24)
bloc = taille + paires + taille + b'APK Sig Block 42'

eocd = bytearray(apk[fin:])
struct.pack_into('<I', eocd, 16, debut_cd + len(bloc))
open(sortie, 'wb').write(apk[:debut_cd] + bloc + apk[debut_cd:fin] + eocd)
print('certificat SHA-256', hashlib.sha256(der).hexdigest())
