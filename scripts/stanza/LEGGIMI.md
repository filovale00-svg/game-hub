# Stanza 3D: come si rifà in Blender

Questi script costruiscono la gaming room dell'ingresso e "cuociono" le luci nelle immagini
della cartella `stanza/` del sito. Servono solo se si vuole cambiare la stanza: il sito non li usa.

## Cosa serve accanto agli script (non è nel repository)

- `assets/`: modelli gratuiti (CC0) di [Poly Haven](https://polyhaven.com/models), in formato glTF:
  `potted_plant_04`, `desk_lamp_arm_01`, `rubber_duck_toy`, `alarm_clock_01`
  (una cartella per modello, con il nome del modello).
- `tex/`: texture gratuite (CC0) di [Poly Haven](https://polyhaven.com/textures), 2K:
  `painted_plaster_wall`, `herringbone_parquet`, `black_walnut_veneer_01`, `knitted_fleece`.
- `poster/`: le immagini dei quadri per le foto di riserva (`208650.jpg`, `1238840.jpg`),
  cioè copertine verticali di Steam. Nel sito i quadri mostrano copertine dei vostri giochi.

## Come si usa (Blender 4.2 o più recente)

```
blender -b --factory-startup --python run_bake.py   # costruisce la stanza e cuoce le luci (circa 20 minuti con una buona scheda video)
blender -b --factory-startup --python anteprima.py  # foto di riserva di sera e di giorno
blender -b --factory-startup --python post.py       # versioni leggere (_m) per i telefoni
```

Il risultato finisce in `web/`: si copia tutto nella cartella `stanza/` del sito.

## Gli strati di luce

Per ogni gruppo di oggetti (stanza, scrivania, pc, extra) escono quattro immagini:

- `_base`: la stanza di sera, senza LED e senza lampada da scrivania
- `_lampada`: solo la luce della lampada da scrivania (il sito la accende e spegne)
- `_led`: solo i LED, in bianco (il colore lo sceglie il sito)
- `_giorno`: la luce della finestra di giorno, con PC e barra del monitor accesi

`stanza.js` le mescola secondo l'ora, così la stanza passa dal giorno alla notte senza ricalcolare niente.
