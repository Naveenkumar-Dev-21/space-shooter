// Translations. Every string drawn with Draw.text / glowText (and every paragraph passed to wrap) goes through tr(),
// so fixed UI text is translated wherever it appears; a few patterns cover strings that carry numbers.
// Languages: English, Spanish, Portuguese, Indonesian (the bitmap fonts carry Latin accents; Devanagari would need
// text shaping the per-glyph fonts can't do).
import { save } from "./save";

export type Lang = "en" | "es" | "pt" | "id";
export const LANGS: Lang[] = ["en", "es", "pt", "id"];
export const LANG_NAME: Record<Lang, string> = { en: "ENGLISH", es: "ESPAÑOL", pt: "PORTUGUÊS", id: "INDONESIA" };

type Dict = Record<string, string>;
// [en, es, pt, id]
const T: [string, string, string, string][] = [
  ["PLAY WHITEOUT", "JUGAR WHITEOUT", "JOGAR WHITEOUT", "MAIN WHITEOUT"],
  ["THE SNOW SURPRISE CAMPAIGN", "LA CAMPAÑA SORPRESA DE NIEVE", "A CAMPANHA SURPRESA NA NEVE", "KAMPANYE KEJUTAN SALJU"],
  ["QUICK STORM", "TORMENTA RÁPIDA", "TEMPESTADE RÁPIDA", "BADAI KILAT"],
  ["3 MINUTES  -  ONE WAVE, ONE BOSS", "3 MINUTOS  -  UNA OLEADA, UN JEFE", "3 MINUTOS  -  UMA ONDA, UM CHEFE", "3 MENIT  -  SATU GELOMBANG, SATU BOS"],
  ["GREEK & NORSE GODS", "DIOSES GRIEGOS Y NÓRDICOS", "DEUSES GREGOS E NÓRDICOS", "DEWA YUNANI & NORDIK"],
  ["DAILY STORM", "TORMENTA DIARIA", "TEMPESTADE DIÁRIA", "BADAI HARIAN"],
  ["MORE MODES", "MÁS MODOS", "MAIS MODOS", "MODE LAIN"],
  ["CAMPAIGN  /  SURVIVAL  /  BOSS RUSH", "CAMPAÑA  /  SUPERVIVENCIA  /  JEFES", "CAMPANHA  /  SOBREVIVÊNCIA  /  CHEFES", "KAMPANYE  /  BERTAHAN  /  BOS BERUNTUN"],
  ["CODEX", "CÓDICE", "CÓDEX", "KODEKS"],
  ["RANKS", "RANKING", "RANKING", "PERINGKAT"],
  ["LEADERBOARD", "CLASIFICACIÓN", "CLASSIFICAÇÃO", "PAPAN SKOR"],
  ["SETTINGS", "AJUSTES", "AJUSTES", "PENGATURAN"],
  ["HOW TO PLAY", "CÓMO JUGAR", "COMO JOGAR", "CARA BERMAIN"],
  ["CREDITS", "CRÉDITOS", "CRÉDITOS", "KREDIT"],
  ["SOMETHING IS WAITING IN THE SNOW", "ALGO ESPERA EN LA NIEVE", "ALGO ESPERA NA NEVE", "SESUATU MENUNGGU DI SALJU"],
  ["DAILY GIFT", "REGALO DIARIO", "PRESENTE DIÁRIO", "HADIAH HARIAN"],
  ["A NEW PRESENT EVERY DAY", "UN REGALO NUEVO CADA DÍA", "UM PRESENTE NOVO TODO DIA", "HADIAH BARU SETIAP HARI"],
  ["TAP TO OPEN", "TOCA PARA ABRIR", "TOQUE PARA ABRIR", "KETUK UNTUK MEMBUKA"],
  ["SNOW CALENDAR  -  ONE DOOR A DAY, DOOR 7 IS THE BIG ONE", "CALENDARIO DE NIEVE  -  UNA PUERTA AL DÍA, LA 7 ES LA GRANDE", "CALENDÁRIO DE NEVE  -  UMA PORTA POR DIA, A 7 É A GRANDE", "KALENDER SALJU  -  SATU PINTU SEHARI, PINTU 7 YANG BESAR"],
  ["HANGAR", "HANGAR", "HANGAR", "HANGGAR"],
  ["LAUNCH", "DESPEGAR", "DECOLAR", "LUNCURKAN"],
  ["LOCKED", "BLOQUEADO", "BLOQUEADO", "TERKUNCI"],
  ["DAILY TRIAL FLIGHT", "VUELO DE PRUEBA DIARIO", "VOO DE TESTE DIÁRIO", "TERBANG UJI HARIAN"],
  ["TRY HELIX ZERO ONCE TODAY", "PRUEBA HELIX ZERO UNA VEZ HOY", "TESTE O HELIX ZERO UMA VEZ HOJE", "COBA HELIX ZERO SEKALI HARI INI"],
  ["SELECT MODE", "ELIGE MODO", "ESCOLHA O MODO", "PILIH MODE"],
  ["BACK", "VOLVER", "VOLTAR", "KEMBALI"],
  ["PAUSED", "PAUSA", "PAUSADO", "JEDA"],
  ["RESUME", "CONTINUAR", "CONTINUAR", "LANJUTKAN"],
  ["RESTART", "REINICIAR", "REINICIAR", "ULANGI"],
  ["QUIT TO MENU", "SALIR AL MENÚ", "SAIR PARA O MENU", "KELUAR KE MENU"],
  ["STOLEN FORMS", "FORMAS ROBADAS", "FORMAS ROUBADAS", "WUJUD CURIAN"],
  ["UPGRADE", "MEJORA", "MELHORIA", "PENINGKATAN"],
  ["VICTORY", "VICTORIA", "VITÓRIA", "MENANG"],
  ["GAME OVER", "FIN DEL JUEGO", "FIM DE JOGO", "PERMAINAN BERAKHIR"],
  ["THE STORM IS CLEARED", "LA TORMENTA HA PASADO", "A TEMPESTADE PASSOU", "BADAI TELAH REDA"],
  ["YOUR SHIP WAS LOST IN THE SNOW", "TU NAVE SE PERDIÓ EN LA NIEVE", "SUA NAVE SE PERDEU NA NEVE", "KAPALMU HILANG DI SALJU"],
  ["SCORE", "PUNTOS", "PONTOS", "SKOR"],
  ["REACHED", "LLEGASTE A", "CHEGOU A", "MENCAPAI"],
  ["ENEMIES DESTROYED", "ENEMIGOS DESTRUIDOS", "INIMIGOS DESTRUÍDOS", "MUSUH DIHANCURKAN"],
  ["BOSSES DEFEATED", "JEFES DERROTADOS", "CHEFES DERROTADOS", "BOS DIKALAHKAN"],
  ["MAX CHAIN", "CADENA MÁXIMA", "SEQUÊNCIA MÁXIMA", "RANTAI MAKS"],
  ["SNOW SURPRISES", "SORPRESAS DE NIEVE", "SURPRESAS NA NEVE", "KEJUTAN SALJU"],
  ["FORMS STOLEN", "FORMAS ROBADAS", "FORMAS ROUBADAS", "WUJUD DICURI"],
  ["TITAN TRANSFORMS", "TRANSFORMACIONES TITÁN", "TRANSFORMAÇÕES TITÃ", "TRANSFORMASI TITAN"],
  ["TIME", "TIEMPO", "TEMPO", "WAKTU"],
  ["PLAY AGAIN", "JUGAR DE NUEVO", "JOGAR DE NOVO", "MAIN LAGI"],
  ["CHRISTMAS RAID", "INCURSIÓN NAVIDEÑA", "INVASÃO DE NATAL", "SERBUAN NATAL"],
  ["SAME MODE AND SHIP", "MISMO MODO Y NAVE", "MESMO MODO E NAVE", "MODE DAN KAPAL SAMA"],
  ["FRIEND", "AMIGO", "AMIGO", "TEMAN"],
  ["THEIR GHOST FLIES WITH YOU  -  RACE IT", "SU FANTASMA VUELA CONTIGO  -  ¡GÁNALE!", "O FANTASMA DELE VOA COM VOCÊ  -  VENÇA-O!", "HANTUNYA TERBANG BERSAMAMU  -  KALAHKAN!"],
  ["OVERDRIVE IS FULL  -  TAP IT TO BECOME THE TITAN!", "¡OVERDRIVE LLENO  -  TÓCALO PARA SER EL TITÁN!", "OVERDRIVE CHEIO  -  TOQUE PARA VIRAR O TITÃ!", "OVERDRIVE PENUH  -  KETUK UNTUK JADI TITAN!"],
  ["OVERDRIVE IS FULL  -  PRESS V TO BECOME THE TITAN!", "¡OVERDRIVE LLENO  -  PULSA V PARA SER EL TITÁN!", "OVERDRIVE CHEIO  -  APERTE V PARA VIRAR O TITÃ!", "OVERDRIVE PENUH  -  TEKAN V UNTUK JADI TITAN!"],
  ["CHRISTMAS EVENT: CANDY CANE LIVERY UNLOCKED FOR EVERY SHIP", "EVENTO NAVIDEÑO: PINTURA BASTÓN DE CARAMELO PARA TODAS LAS NAVES", "EVENTO DE NATAL: PINTURA BENGALA DOCE PARA TODAS AS NAVES", "EVENT NATAL: CORAK PERMEN TONGKAT UNTUK SEMUA KAPAL"],
  ["THE SKY IS RAINING GIFTS", "LLUEVEN REGALOS DEL CIELO", "ESTÁ CHOVENDO PRESENTES", "LANGIT HUJAN HADIAH"],
  ["SILENT NIGHT", "NOCHE DE PAZ", "NOITE FELIZ", "MALAM KUDUS"],
  ["SOMETHING IS INSIDE THE BIG PRESENT", "ALGO HAY DENTRO DEL GRAN REGALO", "HÁ ALGO DENTRO DO GRANDE PRESENTE", "ADA SESUATU DI DALAM KADO BESAR"],
  ["CANDY CANE", "BASTÓN DE CARAMELO", "BENGALA DOCE", "PERMEN TONGKAT"],
  ["XMAS EVENT", "EVENTO NAVIDAD", "EVENTO NATAL", "EVENT NATAL"],
  ["CHRISTMAS 2026", "NAVIDAD 2026", "NATAL 2026", "NATAL 2026"],
  ["Defeat Krampus in the CHRISTMAS RAID (24-26 Dec 2026 only).", "Derrota a Krampus en la INCURSIÓN NAVIDEÑA (solo 24-26 dic 2026).", "Derrote Krampus na INVASÃO DE NATAL (só 24-26 dez 2026).", "Kalahkan Krampus di SERBUAN NATAL (hanya 24-26 Des 2026)."],
  ["QUICK STORM  /  CAMPAIGN  /  SURVIVAL  /  BOSS RUSH", "TORMENTA RÁPIDA  /  CAMPAÑA  /  SUPERVIVENCIA  /  JEFES", "TEMPESTADE RÁPIDA  /  CAMPANHA  /  SOBREVIVÊNCIA  /  CHEFES", "BADAI KILAT  /  KAMPANYE  /  BERTAHAN  /  BOS"],
  ["SHARE CARD", "COMPARTIR", "COMPARTILHAR", "BAGIKAN"],
  ["CHALLENGE FRIENDS", "RETA A TUS AMIGOS", "DESAFIE AMIGOS", "TANTANG TEMAN"],
  ["MAKING CARD...", "CREANDO...", "CRIANDO...", "MEMBUAT..."],
  ["SHARED!", "¡COMPARTIDO!", "COMPARTILHADO!", "DIBAGIKAN!"],
  ["MAIN MENU", "MENÚ PRINCIPAL", "MENU PRINCIPAL", "MENU UTAMA"],
  ["NEW PERSONAL BEST!", "¡NUEVO RÉCORD!", "NOVO RECORDE!", "REKOR BARU!"],
  ["CHALLENGE WON!", "¡RETO GANADO!", "DESAFIO VENCIDO!", "TANTANGAN DIMENANGKAN!"],
  ["CHALLENGE BEATEN!", "¡RETO SUPERADO!", "DESAFIO SUPERADO!", "TANTANGAN TERLAMPAUI!"],
  ["CHALLENGE BEATEN", "RETO SUPERADO", "DESAFIO SUPERADO", "TANTANGAN TERLAMPAUI"],
  ["KEEP GOING FOR A BIGGER LEAD", "SIGUE PARA AMPLIAR LA VENTAJA", "CONTINUE PARA AUMENTAR A VANTAGEM", "TERUS UNTUK MEMPERLEBAR SELISIH"],
  ["CHALLENGE!", "¡RETO!", "DESAFIO!", "TANTANGAN!"],
  ["A PILOT SENT YOU THEIR SCORE  -  CAN YOU BEAT IT?", "UN PILOTO TE ENVIÓ SU PUNTUACIÓN  -  ¿PUEDES SUPERARLA?", "UM PILOTO ENVIOU A PONTUAÇÃO  -  CONSEGUE SUPERAR?", "SEORANG PILOT MENGIRIM SKORNYA  -  BISAKAH KAMU MENGALAHKANNYA?"],
  ["SCORE TO BEAT", "PUNTUACIÓN A SUPERAR", "PONTUAÇÃO A SUPERAR", "SKOR YANG HARUS DIKALAHKAN"],
  ["ACCEPT CHALLENGE", "ACEPTAR RETO", "ACEITAR DESAFIO", "TERIMA TANTANGAN"],
  ["PICK YOUR SHIP", "ELIGE TU NAVE", "ESCOLHA SUA NAVE", "PILIH KAPALMU"],
  ["NOT NOW", "AHORA NO", "AGORA NÃO", "NANTI SAJA"],
  ["ENJOYING IT? VOTE FOR US", "¿TE GUSTA? ¡VÓTANOS!", "ESTÁ CURTINDO? VOTE EM NÓS", "SUKA? BERI KAMI SUARA"],
  ["THANK YOU, PILOT!", "¡GRACIAS, PILOTO!", "OBRIGADO, PILOTO!", "TERIMA KASIH, PILOT!"],
  ["SNOW SURPRISE JAM ON RUN.world", "JAM SNOW SURPRISE EN RUN.world", "JAM SNOW SURPRISE NO RUN.world", "JAM SNOW SURPRISE DI RUN.world"],
  ["COMMUNITY BOSS", "JEFE COMUNITARIO", "CHEFE DA COMUNIDADE", "BOS KOMUNITAS"],
  ["EVERY PILOT ON RUN.world FIGHTS THE SAME ONE", "TODOS LOS PILOTOS DE RUN.world LUCHAN CONTRA EL MISMO", "TODOS OS PILOTOS DO RUN.world ENFRENTAM O MESMO", "SEMUA PILOT DI RUN.world MELAWAN BOS YANG SAMA"],
  ["COLOSSUS DOWN!", "¡COLOSO DERRIBADO!", "COLOSSO DERRUBADO!", "KOLOSUS TUMBANG!"],
  ["DEFEATED THIS WEEK!", "¡DERROTADO ESTA SEMANA!", "DERROTADO ESTA SEMANA!", "DIKALAHKAN MINGGU INI!"],
  ["NEXT ONE MONDAY", "EL PRÓXIMO, EL LUNES", "O PRÓXIMO NA SEGUNDA", "BERIKUTNYA HARI SENIN"],
  ["CLAIM +3 FP", "RECLAMA +3 PV", "RESGATE +3 PV", "KLAIM +3 PT"],
  ["TOP DAMAGE DEALERS", "MÁS DAÑO INFLIGIDO", "MAIOR DANO CAUSADO", "PEMBERI DAMAGE TERBESAR"],
  ["JOIN THE FIGHT", "ÚNETE A LA PELEA", "ENTRE NA LUTA", "IKUT BERTEMPUR"],
  ["QUICK STORM - 3 MINUTES", "TORMENTA RÁPIDA - 3 MINUTOS", "TEMPESTADE RÁPIDA - 3 MINUTOS", "BADAI KILAT - 3 MENIT"],
  ["CONTACTING THE FLEET...", "CONTACTANDO A LA FLOTA...", "CONTATANDO A FROTA...", "MENGHUBUNGI ARMADA..."],
  ["DAILY MISSIONS", "MISIONES DIARIAS", "MISSÕES DIÁRIAS", "MISI HARIAN"],
  ["COMPLETE", "COMPLETADA", "CONCLUÍDA", "SELESAI"],
  ["PLAY QUICK STORM", "JUGAR TORMENTA RÁPIDA", "JOGAR TEMPESTADE RÁPIDA", "MAIN BADAI KILAT"],
  ["Progress adds up across every run today, in any mode.", "El progreso se suma en cada partida de hoy, en cualquier modo.", "O progresso soma em cada partida de hoje, em qualquer modo.", "Progres terkumpul dari setiap permainan hari ini, di mode apa pun."],
  ["SNOW CODEX", "CÓDICE DE NIEVE", "CÓDEX DE NEVE", "KODEKS SALJU"],
  ["SURPRISES", "SORPRESAS", "SURPRESAS", "KEJUTAN"],
  ["BOSSES", "JEFES", "CHEFES", "BOS"],
  ["MEDALS", "MEDALLAS", "MEDALHAS", "MEDALI"],
  ["BOSS GALLERY", "GALERÍA DE JEFES", "GALERIA DE CHEFES", "GALERI BOS"],
  ["TAP TO CLOSE", "TOCA PARA CERRAR", "TOQUE PARA FECHAR", "KETUK UNTUK MENUTUP"],
  ["NOT YET DEFEATED", "AÚN SIN DERROTAR", "AINDA NÃO DERROTADO", "BELUM DIKALAHKAN"],
  ["UNKNOWN THREAT", "AMENAZA DESCONOCIDA", "AMEAÇA DESCONHECIDA", "ANCAMAN TAK DIKENAL"],
  ["UNDISCOVERED", "SIN DESCUBRIR", "NÃO DESCOBERTO", "BELUM DITEMUKAN"],
  ["NO SCORES YET  -  BE THE FIRST", "AÚN NO HAY PUNTUACIONES  -  SÉ EL PRIMERO", "AINDA SEM PONTUAÇÕES  -  SEJA O PRIMEIRO", "BELUM ADA SKOR  -  JADILAH YANG PERTAMA"],
  ["GLOBAL RANKINGS", "RANKING MUNDIAL", "RANKING MUNDIAL", "PERINGKAT GLOBAL"],
  ["LOADING...", "CARGANDO...", "CARREGANDO...", "MEMUAT..."],
  ["MUSIC", "MÚSICA", "MÚSICA", "MUSIK"],
  ["SOUND FX", "EFECTOS", "EFEITOS", "EFEK SUARA"],
  ["SCREEN SHAKE", "VIBRACIÓN DE PANTALLA", "TREMOR DE TELA", "GUNCANGAN LAYAR"],
  ["REDUCED FLASH", "MENOS DESTELLOS", "MENOS FLASHES", "KILATAN DIKURANGI"],
  ["HI-VIS ENEMY BULLETS", "BALAS ENEMIGAS VISIBLES", "TIROS INIMIGOS VISÍVEIS", "PELURU MUSUH JELAS"],
  ["QUALITY", "CALIDAD", "QUALIDADE", "KUALITAS"],
  ["TOUCH CONTROLS", "CONTROLES TÁCTILES", "CONTROLES DE TOQUE", "KONTROL SENTUH"],
  ["RIGHT-HANDED", "DIESTRO", "DESTRO", "TANGAN KANAN"],
  ["LEFT-HANDED", "ZURDO", "CANHOTO", "TANGAN KIRI"],
  ["HAPTICS", "VIBRACIÓN", "VIBRAÇÃO", "GETARAN"],
  ["AUTO-FIRE (KEYBOARD)", "DISPARO AUTOMÁTICO (TECLADO)", "TIRO AUTOMÁTICO (TECLADO)", "TEMBAK OTOMATIS (KEYBOARD)"],
  ["DIFFICULTY", "DIFICULTAD", "DIFICULDADE", "TINGKAT KESULITAN"],
  ["SHOW FPS", "MOSTRAR FPS", "MOSTRAR FPS", "TAMPILKAN FPS"],
  ["LANGUAGE", "IDIOMA", "IDIOMA", "BAHASA"],
  ["Difficulty applies to new runs", "La dificultad se aplica a partidas nuevas", "A dificuldade vale para novas partidas", "Tingkat kesulitan berlaku di permainan baru"],
  ["ON", "SÍ", "SIM", "AKTIF"],
  ["OFF", "NO", "NÃO", "MATI"],
  ["FULL", "TOTAL", "TOTAL", "PENUH"],
  ["REDUCED", "REDUCIDA", "REDUZIDO", "DIKURANGI"],
  ["HIGH", "ALTA", "ALTA", "TINGGI"],
  ["LOW", "BAJA", "BAIXA", "RENDAH"],
  ["EASY", "FÁCIL", "FÁCIL", "MUDAH"],
  ["NORMAL", "NORMAL", "NORMAL", "NORMAL"],
  ["HARD", "DIFÍCIL", "DIFÍCIL", "SULIT"],
  ["DRAG ANYWHERE TO FLY  -  YOU FIRE AUTOMATICALLY", "ARRASTRA PARA VOLAR  -  DISPARAS SOLO", "ARRASTE PARA VOAR  -  VOCÊ ATIRA SOZINHO", "GESER UNTUK TERBANG  -  MENEMBAK OTOMATIS"],
  ["SHOOT THE SNOW CACHES  -  EACH HIDES A SURPRISE", "DISPARA A LOS ALIJOS DE NIEVE  -  CADA UNO ESCONDE UNA SORPRESA", "ATIRE NOS ESCONDERIJOS DE NEVE  -  CADA UM TEM UMA SURPRESA", "TEMBAK TUMPUKAN SALJU  -  MASING-MASING MENYIMPAN KEJUTAN"],
  ["TAP MODE TO TRANSFORM YOUR SHIP", "TOCA MODO PARA TRANSFORMAR TU NAVE", "TOQUE MODO PARA TRANSFORMAR SUA NAVE", "KETUK MODE UNTUK MENGUBAH KAPAL"],
  ["FILL OVERDRIVE, THEN TAP IT TO BECOME THE TITAN", "LLENA EL OVERDRIVE Y TÓCALO PARA SER EL TITÁN", "ENCHA O OVERDRIVE E TOQUE PARA VIRAR O TITÃ", "ISI OVERDRIVE, LALU KETUK UNTUK MENJADI TITAN"],
  ["TAP MODE: HELIX ZERO BECOMES A SWORD MECHA", "TOCA MODO: HELIX ZERO SE VUELVE UN MECHA CON ESPADA", "TOQUE MODO: HELIX ZERO VIRA UM MECHA COM ESPADA", "KETUK MODE: HELIX ZERO MENJADI MECHA BERPEDANG"],
  ["THE BLADE CUTS ENEMY BULLETS OUT OF THE AIR", "LA ESPADA CORTA LAS BALAS ENEMIGAS EN EL AIRE", "A ESPADA CORTA OS TIROS INIMIGOS NO AR", "PEDANG MEMOTONG PELURU MUSUH DI UDARA"],
  ["OVERDRIVE IS FULL  -  TAP IT!", "OVERDRIVE LLENO  -  ¡TÓCALO!", "OVERDRIVE CHEIO  -  TOQUE!", "OVERDRIVE PENUH  -  KETUK!"],
  ["SKIP", "SALTAR", "PULAR", "LEWATI"],
  ["THAT WAS HELIX ZERO", "ESO FUE HELIX ZERO", "ESSE FOI O HELIX ZERO", "ITULAH HELIX ZERO"],
  ["THE FINAL MACHINE", "LA MÁQUINA FINAL", "A MÁQUINA FINAL", "MESIN TERAKHIR"],
  ["START YOUR FIRST FLIGHT", "EMPIEZA TU PRIMER VUELO", "COMECE SEU PRIMEIRO VOO", "MULAI PENERBANGAN PERTAMA"],
  ["Every pilot starts in the VANGUARD. HELIX ZERO is earned.", "Todo piloto empieza en la VANGUARD. HELIX ZERO hay que ganarlo.", "Todo piloto começa na VANGUARD. O HELIX ZERO precisa ser conquistado.", "Setiap pilot mulai dengan VANGUARD. HELIX ZERO harus diraih."],
  ["Or take it out once a day as a DAILY TRIAL FLIGHT from the hangar.", "O pruébalo una vez al día con el VUELO DE PRUEBA DIARIO del hangar.", "Ou use uma vez por dia no VOO DE TESTE DIÁRIO do hangar.", "Atau coba sekali sehari lewat TERBANG UJI HARIAN di hanggar."],
  ["Every point of damage you deal to any boss, in any mode, also hits the Colossus. Bring it down together: everyone who helped gets +3 Flight Points. A new Colossus arrives every Monday.", "Cada punto de daño que haces a cualquier jefe, en cualquier modo, también golpea al Coloso. Derríbenlo juntos: todos los que ayuden ganan +3 Puntos de Vuelo. Cada lunes llega un Coloso nuevo.", "Todo dano que você causa a qualquer chefe, em qualquer modo, também atinge o Colosso. Derrubem juntos: todos que ajudarem ganham +3 Pontos de Voo. Um novo Colosso chega toda segunda.", "Setiap damage yang kamu berikan ke bos mana pun, di mode apa pun, juga mengenai Kolosus. Kalahkan bersama: semua yang membantu dapat +3 Poin Terbang. Kolosus baru datang setiap Senin."],
  ["WARNING", "ALERTA", "ALERTA", "PERINGATAN"],
  ["OVERDRIVE READY", "OVERDRIVE LISTO", "OVERDRIVE PRONTO", "OVERDRIVE SIAP"],
  ["WAVE CLEAR", "OLEADA SUPERADA", "ONDA CONCLUÍDA", "GELOMBANG BERSIH"],
  ["A GIFT FOR YOU?", "¿UN REGALO PARA TI?", "UM PRESENTE PRA VOCÊ?", "HADIAH UNTUKMU?"],
  ["SHOOT IT OPEN", "DISPARA PARA ABRIRLO", "ATIRE PARA ABRIR", "TEMBAK UNTUK MEMBUKANYA"],
  ["FINAL FORM", "FORMA FINAL", "FORMA FINAL", "WUJUD TERAKHIR"],
  ["TRANSFORMING", "TRANSFORMÁNDOSE", "TRANSFORMANDO", "BERUBAH WUJUD"],
  ["MISSIONS", "MISIONES", "MISSÕES", "MISI"],
  // How to Play
  ["FLY", "VUELA", "VOE", "TERBANG"],
  ["TRANSFORM", "TRANSFÓRMATE", "TRANSFORME", "BERUBAH"],
  ["STEAL FORMS", "ROBA FORMAS", "ROUBE FORMAS", "CURI WUJUD"],
  ["SHIELDS", "ESCUDOS", "ESCUDOS", "PERISAI"],
  ["SURVIVE", "SOBREVIVE", "SOBREVIVA", "BERTAHAN"],
  ["SNOW CACHES", "ALIJOS DE NIEVE", "ESCONDERIJOS DE NEVE", "TUMPUKAN SALJU"],
  ["Phone: drag anywhere - your ship follows your finger without hiding under it. Keyboard: WASD / arrows. You fire automatically.", "Móvil: arrastra en cualquier parte; la nave sigue tu dedo sin quedar debajo. Teclado: WASD / flechas. Disparas automáticamente.", "Celular: arraste em qualquer lugar; a nave segue seu dedo sem ficar embaixo dele. Teclado: WASD / setas. Você atira automaticamente.", "Ponsel: geser di mana saja, kapal mengikuti jarimu tanpa tertutup. Keyboard: WASD / panah. Kamu menembak otomatis."],
  ["MODE (C) cycles Fighter, Strike Jet (fast, focused fire) and Bulwark (slow, a front shield blocks bullets).", "MODO (C) alterna Caza, Jet de Asalto (rápido, fuego concentrado) y Bastión (lento, un escudo frontal bloquea balas).", "MODO (C) alterna Caça, Jato de Ataque (rápido, tiro concentrado) e Baluarte (lento, um escudo frontal bloqueia tiros).", "MODE (C) berganti Fighter, Strike Jet (cepat, tembakan terpusat) dan Bulwark (lambat, perisai depan menahan peluru)."],
  ["Damage, kills and near-misses fill Overdrive. Trigger it (V) to unfold into your ship's Titan: a beam, homing plasma, no damage.", "El daño, las bajas y los roces llenan el Overdrive. Actívalo (V) para desplegar el Titán de tu nave: rayo, plasma teledirigido e inmunidad.", "Dano, abates e quase-acertos enchem o Overdrive. Ative (V) para virar o Titã da sua nave: raio, plasma teleguiado e imunidade.", "Damage, kill dan nyaris kena mengisi Overdrive. Aktifkan (V) untuk menjadi Titan kapalmu: sinar, plasma pelacak, kebal damage."],
  ["Every boss drops its core. Absorb it to keep one of its powers for the rest of the run - each form changes with your mode.", "Cada jefe suelta su núcleo. Absórbelo para quedarte con uno de sus poderes el resto de la partida; cada forma cambia con tu modo.", "Todo chefe solta seu núcleo. Absorva para manter um dos poderes até o fim da partida; cada forma muda com o seu modo.", "Setiap bos menjatuhkan intinya. Serap untuk menyimpan satu kekuatannya sampai akhir permainan; tiap wujud berubah sesuai mode."],
  ["Your hitbox is the glowing core. Dash (Shift / DASH) to slip through bullets. Bomb (B) clears the screen. Frost bullets chill you.", "Tu punto débil es el núcleo brillante. Esquiva (Shift / DASH) entre las balas. La bomba (B) limpia la pantalla. Las balas de escarcha te ralentizan.", "Seu ponto de impacto é o núcleo brilhante. Esquive (Shift / DASH) entre os tiros. A bomba (B) limpa a tela. Tiros de gelo te deixam lento.", "Titik kenamu adalah inti yang bersinar. Dash (Shift / DASH) untuk menembus peluru. Bom (B) membersihkan layar. Peluru es memperlambatmu."],
];

const DICTS: Record<Lang, Dict> = { en: {}, es: {}, pt: {}, id: {} };
for (const [en, es, pt, id] of T) {
  DICTS.es[en] = es;
  DICTS.pt[en] = pt;
  DICTS.id[en] = id;
}
// strings that carry numbers: [pattern, es, pt, id] ($1.. keep the captured parts)
const PATTERNS: [RegExp, string, string, string][] = [
  [/^WAVE (\d+) \/ (\d+)$/, "OLEADA $1 / $2", "ONDA $1 / $2", "GELOMBANG $1 / $2"],
  [/^WAVE (\d+)$/, "OLEADA $1", "ONDA $1", "GELOMBANG $1"],
  [/^MISSIONS (\d)\/(\d)$/, "MISIONES $1/$2", "MISSÕES $1/$2", "MISI $1/$2"],
  [/^(\d+)% HP LEFT$/, "QUEDA $1% DE VIDA", "RESTA $1% DE VIDA", "SISA $1% HP"],
  [/^BEAT ([\d,]+)$/, "SUPERA $1", "SUPERE $1", "KALAHKAN $1"],
  [/^TARGET ([\d,]+)$/, "OBJETIVO $1", "META $1", "TARGET $1"],
  [/^FLIGHT POINTS (\d+)   -   NEXT SHIP: (.+) AT (\d+)$/, "PUNTOS DE VUELO $1   -   PRÓXIMA NAVE: $2 CON $3", "PONTOS DE VOO $1   -   PRÓXIMA NAVE: $2 COM $3", "POIN TERBANG $1   -   KAPAL BERIKUTNYA: $2 DI $3"],
  [/^([\d,]+) POINTS FROM YOUR BEST  \((\d+)%\)$/, "A $1 PUNTOS DE TU RÉCORD  ($2%)", "A $1 PONTOS DO SEU RECORDE  ($2%)", "$1 POIN DARI REKORMU  ($2%)"],
  [/^AHEAD \+([\d,]+)$/, "ADELANTE +$1", "À FRENTE +$1", "UNGGUL +$1"],
  [/^BEHIND -([\d,]+)$/, "ATRÁS -$1", "ATRÁS -$1", "TERTINGGAL -$1"],
  [/^EVENT  -  ENDS IN (.+)  -  CANDY CANE LIVERY$/, "EVENTO  -  TERMINA EN $1  -  PINTURA BASTÓN", "EVENTO  -  TERMINA EM $1  -  PINTURA BENGALA", "EVENT  -  BERAKHIR $1  -  CORAK PERMEN"],
  [/^EVENT  -  ENDS IN (.+)  -  CANDY CANE EARNED$/, "EVENTO  -  TERMINA EN $1  -  PINTURA GANADA", "EVENTO  -  TERMINA EM $1  -  PINTURA GANHA", "EVENT  -  BERAKHIR $1  -  CORAK DIRAIH"],
  [/^MEDAL EARNED: (.+)$/, "MEDALLA GANADA: $1", "MEDALHA CONQUISTADA: $1", "MEDALI DIRAIH: $1"],
  [/^NEW SHIP UNLOCKED: (.+)$/, "NAVE DESBLOQUEADA: $1", "NAVE DESBLOQUEADA: $1", "KAPAL TERBUKA: $1"],
  [/^(\d+) \/ (\d+) EARNED$/, "$1 / $2 GANADAS", "$1 / $2 CONQUISTADAS", "$1 / $2 DIRAIH"],
];

let cur: Lang = "en";
/** Pick the language from the save, or from the device when it is set to auto. */
export function refreshLang(): void {
  const s = save.data.lang as Lang;
  if (LANGS.includes(s)) cur = s;
  else {
    const nav = (typeof navigator !== "undefined" ? navigator.language : "en").toLowerCase();
    cur = nav.startsWith("es") ? "es" : nav.startsWith("pt") ? "pt" : nav.startsWith("id") || nav.startsWith("in") ? "id" : "en";
  }
}
export function lang(): Lang {
  return cur;
}
/** Translate a UI string (unknown strings come back unchanged). */
const memo = new Map<string, string>();
let memoLang: Lang = "en";
export function tr(s: string): string {
  if (cur === "en" || !s) return s;
  if (memoLang !== cur) {
    memo.clear();
    memoLang = cur;
  }
  const m = memo.get(s);
  if (m !== undefined) return m;
  const out = translate(s);
  if (memo.size > 4000) memo.clear(); // damage numbers etc. make many one-off strings
  memo.set(s, out);
  return out;
}
function translate(s: string): string {
  const hit = DICTS[cur][s];
  if (hit) return hit;
  // numbers-only strings (scores, damage) never need translating
  if (/^[\d,.+%x -]*$/.test(s)) return s;
  const li = LANGS.indexOf(cur);
  for (const p of PATTERNS) if (p[0].test(s)) return s.replace(p[0], p[li] as string); // LANGS order matches the columns
  return s;
}
