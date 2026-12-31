import 'dart:io';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'radar.dart';
import 'zones.dart';

const verdictColors = {Verdict.sign: Night.accent, Verdict.follow: Night.warn, Verdict.pass: Night.down};

/// Written by one of the demonstration accounts (infra/demo/avis.sql).
const _demo = 'Avis de démonstration';

/// Is there more in it than five marks?
bool worthReading(Observation o) => o.note != _demo && (o.note != null || o.zones.isNotEmpty || o.hasPhoto || o.matchLabel != null || o.place != null || o.ratings.isEmpty);

/// One observation, sent or still in the phone.
class ObservationCard extends StatelessWidget {
  const ObservationCard({super.key, required this.observation, this.showPlayer = true, this.footer});

  final Observation observation;
  final bool showPlayer;
  final Widget? footer;

  @override
  Widget build(BuildContext context) {
    final o = observation, average = o.average;
    final where = [?o.matchLabel, ?o.place].join(', ');
    return Panel(
      onTap: showPlayer && o.playerId != null ? () => context.push('/joueurs/${o.playerId}') : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(showPlayer ? o.playerName : (where.isEmpty ? 'Observation' : where), style: type(18, weight: 800, height: 1.15)),
                    const SizedBox(height: 4),
                    Text([if (showPlayer && where.isNotEmpty) where, f.day(o.seenAt), if (!showPlayer) ?o.author].join(', '), style: type(13.5, color: Night.muted, height: 1.35)),
                    const SizedBox(height: 10),
                    Label(o.verdict.label, color: verdictColors[o.verdict]!),
                  ],
                ),
              ),
              if (o.ratings.isNotEmpty) ...[
                RadarView(ratings: o.ratings),
                const SizedBox(width: 10),
                Text(f.decimal(average!), style: display(28, color: Night.accent, width: 90)),
              ],
            ],
          ),
          if (o.note != null) Padding(padding: const EdgeInsets.only(top: 14), child: Text(o.note!, style: type(15, height: 1.45))),
          if (o.zones.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 14), child: ZonePitch(zones: o.zones)),
          if (o.hasPhoto || o.photoPath != null) Padding(padding: const EdgeInsets.only(top: 14), child: _photo(context)),
          ?footer,
        ],
      ),
    );
  }

  Widget _photo(BuildContext context) {
    Widget frame(ImageProvider image) => ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: AspectRatio(aspectRatio: 1.5, child: Image(image: image, fit: BoxFit.cover, semanticLabel: 'Photo prise au stade', errorBuilder: (_, _, _) => const ColoredBox(color: Night.raised))),
    );
    if (observation.photoPath != null) return frame(FileImage(File(observation.photoPath!)));
    return FutureBuilder(
      future: Services.of(context).api.privatePicture('/observations/${observation.id}/photo'),
      builder: (context, photo) => photo.data == null || photo.data!.isEmpty ? const SizedBox.shrink() : frame(MemoryImage(photo.data!)),
    );
  }
}
