"""Mixes the sound of dinner in the piazza: a crowd murmur and three tables near enough to follow.

The Italian lines are spoken by a text-to-speech model (Supertonic 3, OpenRAIL-M); the voices are synthetic, not recordings of people.
  python3 tools/build_voices.py lines out/lines.json          write the script to be spoken
  python3 tools/build_voices.py school-lines out/school.json   the same for the children in the school yard
  python3 tools/build_voices.py mix <dir of NNN.npy> <outdir>  mix the spoken lines (44.1 kHz float32, one file a line)
  python3 tools/build_voices.py school <dir of NNN.npy> <outdir>
"""
import json, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
# table conversations: (speaker, speed, line)
A=[(0,1.05,"Allora, che prendiamo? Io ho una fame..."),(5,1.1,"Per me gli scialatielli ai frutti di mare."),(0,1.1,"Buoni! Io invece prendo le alici fritte."),(6,1.05,"E una caraffa di vino bianco, no?"),(5,1.15,"Sì, sì, bello freddo però!"),(1,1.05,"Buonasera! Siete pronti per ordinare?"),(0,1.1,"Sì, grazie. Cominciamo con un antipasto per tutti."),(1,1.1,"Benissimo. Acqua naturale o frizzante?"),(6,1.1,"Frizzante, per favore."),(1,1.1,"Perfetto, arrivo subito.")]
B=[(7,1.1,"Ma l'hai sentita, Carmela? Si sposa a giugno!"),(2,1.05,"Ma dai! Davvero? E con chi?"),(7,1.15,"Con il figlio del pescatore, quello di Maiori."),(2,1.1,"Ah, un bravo ragazzo."),(8,1.05,"E la festa dove la fanno, qui in piazza?"),(7,1.1,"Certo, dove se no? Tutto il paese viene!"),(2,1.1,"Mamma mia, che bello. Salute!"),(8,1.1,"Alla salute! Cin cin!"),(7,1.15,"Mangia, mangia, che si fredda."),(2,1.05,"Questa pasta è buonissima, davvero.")]
C=[(3,1.05,"Oggi il mare era una meraviglia."),(9,1.1,"Sì, l'acqua era caldissima. Siamo rimasti fino alle sette."),(4,1.05,"Domani andiamo a piedi fino ad Amalfi?"),(3,1.1,"Volentieri, ma non troppo presto, eh!"),(9,1.15,"Scusi! Ci porta il conto, per favore?"),(4,1.1,"Aspetta, prima il caffè. E il dolce al limone."),(9,1.1,"Hai ragione, il dolce al limone non si può saltare."),(3,1.1,"Due caffè e un limoncello, grazie."),(4,1.1,"Offro io stasera."),(9,1.15,"No no no, l'ultima volta hai pagato tu!")]
G=["Ma sì, te l'ho detto ieri, no? Non mi ascolti mai.","Quest'anno i limoni sono grandi così, guarda.","E allora lui mi fa, guarda che la macchina non è mia.","Hai chiamato tua madre? Era preoccupata.","Il pesce è fresco, l'hanno preso stamattina.","Un'altra bottiglia? Ma sì, dai, siamo in vacanza.","Che caldo che faceva oggi sulla spiaggia, non si respirava.","Mio nonno abitava proprio lì, dietro la chiesa.","La domenica veniamo sempre qui, tutta la famiglia.","Passami il pane, per favore. Grazie.","Ma quanto è bella questa piazza la sera, eh?","No, guarda, secondo me la partita la perdono anche stavolta.","Il bambino vuole il gelato. Dopo, amore, dopo!","Senti, domani mattina passa il pullman alle otto e mezza.","Buonissimo, veramente buonissimo. Complimenti allo chef.","Ci siamo conosciuti a Napoli, vent'anni fa.","Un piatto di spaghetti alle vongole e una frittura mista.","Ma che dici! Non è possibile, io non ci credo.","Attento al bicchiere! Ecco, lo sapevo.","Buonasera signora, come sta? Tutto bene?","E poi abbiamo preso la barca fino a Positano.","Un po' di parmigiano? No, sul pesce no, per carità!","Le scale fino a casa sono duecento, le conto ogni giorno.","Ciao Peppe! Vieni, siediti con noi.","Abbiamo finito il vino. Cameriere!","Mia sorella arriva sabato con i bambini.","Il segreto è l'olio buono, il resto viene da sé.","Che ore sono? È già così tardi?","Domani cucino io, promesso. Parmigiana di melanzane.","Ah, che ridere! Me lo ricordo, me lo ricordo!"]
L=A+B+C+[((i*3+1)%10,1.0+.05*(i%4),x) for i,x in enumerate(G)]
# children at play, spoken slowly and then raised in pitch and pace together
K=["Dai, passa la palla! Passa!", "Non vale! Non vale!", "Tocca a me! Adesso tocca a me!", "Uno, due, tre, stella!", "Aspettami! Aspettami!", "Prendimi se ci riesci!", "Maestra! Maestra, guarda!", "Gol! Gol!", "Vieni qui! Corri!", "No, io non gioco più!", "Chi arriva ultimo paga il gelato!", "Sono qui! Non mi trovi!", "Giochiamo a nascondino?", "Quattro, cinque, sei, sette, otto, nove, dieci!", "Ehi! Quella è la mia merenda!", "Ahi! Mi hai spinto!", "Bravo! Ancora! Ancora!", "Sì! Abbiamo vinto!", "Tira! Tira forte!", "Dai, muoviti!", "Ma sei matto?", "Anch'io! Anch'io voglio giocare!", "Eccolo! È lassù!", "Ah, ah, ah! Che ridere!"]
KV=[(1,3),(2,0)] # the brighter voices
KL=[(v,.82+.04*(i%3),x) for i,x in enumerate(K) for v in KV[i%2]]
SR, LEAD = 44100, .1  # each loop carries a little of its own start and end, so players can loop inside the padding


def mix(src, out):
    rng = np.random.default_rng(7); clip = [trim(np.load(f'{src}/{i:03d}.npy')) for i in range(len(L))]
    for k, (a, b) in enumerate([(0, 10), (10, 20), (20, 30)]):
        t, parts = .6, []
        for c in clip[a:b]: parts.append((t, c * .2 / rms(c))); t += len(c) / SR + rng.choice([.15, .3, .5, 1.1])
        n = int((t + 7) * SR); m = np.zeros(n)
        for s, c in parts: add(m, s, c)
        cutlery(m, rng, 1.1, .16); save(room(m, .16, rng), f'{out}/table-{k + 1}.mp3', 56)
    n = 47 * SR; m = np.zeros(n); order = [i for r in range(2) for i in rng.permutation(len(L))]
    for i in order: # the same lines a little faster, slower, higher and lower, so that no voice stands out
        p = int(rng.integers(92, 110)); c = resample_poly(clip[i], 100, p); add(m, rng.uniform(0, 47), c * .2 / rms(c) * rng.uniform(.25, 1))
    m = wrap(m, lambda x: sosfilt(butter(2, [170, 2300], 'band', fs=SR, output='sos'), x)); m /= rms(m) / .2; cutlery(m, rng, 2.2, .3); save(room(m, .55, rng), f'{out}/crowd.mp3', 64)


def school(src, out):
    """The yard at break: a few dozen children, some near and most further off, shouting, counting and running about."""
    rng = np.random.default_rng(11); clip = [trim(np.load(f'{src}/{i:03d}.npy')) for i in range(len(KL))]; T = 34; m = np.zeros(T * SR); far = np.zeros(T * SR)
    for rep in range(7):
        for i in rng.permutation(len(KL)):
            c = resample_poly(clip[i], 100, int(rng.integers(134, 164))); c = np.tanh(c * .2 / rms(c) * 2.2); c = c * .2 / rms(c); near = rep < 1 and rng.random() < .6; add(m if near else far, rng.uniform(0, T), c * (rng.uniform(.5, .9) if near else rng.uniform(.2, .75)))
    far = wrap(far, lambda x: sosfilt(butter(2, [420, 3400], 'band', fs=SR, output='sos'), x)); far /= rms(far) / .2; m = m + far * .62
    for _ in range(26): # a ball on the ground, slower and lower as it settles
        t, gap, v = rng.uniform(0, T), rng.uniform(.3, .55), rng.uniform(.25, .6)
        for k in range(int(rng.integers(1, 6))): q = np.arange(int(.12 * SR)) / SR; add(m, t, (np.sin(6.283 * 145 * q * (1 - q)) + .3 * rng.normal(size=len(q)) * np.exp(-q / .006)) * np.exp(-q / .028) * v); t += gap; gap *= .82; v *= .75
    save(room(m, .5, rng), f'{out}/school.mp3', 56)


rms = lambda a: float(np.sqrt(np.mean(a ** 2)))
def trim(a): i = np.flatnonzero(np.abs(a) > .012); return a[max(0, i[0] - 900):i[-1] + 2500].astype(float)
def add(m, t, c): np.add.at(m, (int(t * SR) + np.arange(len(c))) % len(m), c)
def wrap(m, f): return f(np.concatenate([m[-3 * SR:], m]))[3 * SR:]


def cutlery(m, rng, rate, level):
    """Forks on plates, glasses touching and the odd chair leg on stone."""
    for _ in range(int(len(m) / SR * rate)):
        u = rng.random(); t0 = rng.uniform(0, len(m) / SR); v = level * rng.uniform(.15, 1) ** 1.5
        if u < .74: hits, f0, d, P = rng.integers(1, 4), rng.uniform(1900, 3600), rng.uniform(.018, .06), [1, 1.72, 2.41, 3.13]
        elif u < .95: hits, f0, d, P = rng.integers(1, 3), rng.uniform(2300, 3300), rng.uniform(.16, .34), [1, 2.32, 4.1]
        else:
            q = np.arange(int(.35 * SR)) / SR; add(m, t0, sosfilt(butter(2, [240, 900], 'band', fs=SR, output='sos'), rng.normal(size=len(q))) * np.sin(q / .35 * np.pi) * (1 + np.sin(q * 6.28 * 47)) * v * .7); continue
        for h in range(hits):
            q = np.arange(int(d * 7 * SR)) / SR; s = sum(np.sin(6.283 * f0 * p * rng.uniform(.99, 1.01) * q) * np.exp(-q / d * (1 + i * .8)) / (i + 1) for i, p in enumerate(P)); add(m, t0 + h * rng.uniform(.09, .22), s * v * .5)


def room(m, wet, rng):
    """An open square with houses all round: a few early echoes and a short tail."""
    q = np.arange(int(1.1 * SR)) / SR; h = rng.normal(size=len(q)) * np.exp(-q / .16) * (q > .02); h = sosfilt(butter(1, 2600, fs=SR, output='sos'), h); h /= np.sqrt((h ** 2).sum()); w = wrap(m, lambda x: fftconvolve(x, h)[:len(x)])
    for d, g in [(.031, .35), (.054, .27), (.083, .2)]: w = w + np.roll(m, int(d * SR)) * g
    return m + w * wet


def save(m, path, kbps):
    m = np.tanh(m * .13 / rms(m) * 1.2); pad = int(LEAD * SR); x = np.concatenate([m[-pad:], m, m[:pad * 3]]); r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-b:a', f'{kbps}k', path], input=x.astype(np.float32).tobytes(), check=True); print(path, round(len(m) / SR, 3))


if __name__ == '__main__':
    if sys.argv[1] == 'lines': json.dump(L, open(sys.argv[2], 'w'))
    elif sys.argv[1] == 'school-lines': json.dump(KL, open(sys.argv[2], 'w'))
    elif sys.argv[1] == 'school': school(*sys.argv[2:4])
    else: mix(*sys.argv[2:4])
