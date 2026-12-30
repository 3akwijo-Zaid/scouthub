import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'halftone.dart';
import 'services.dart';
import 'theme.dart';
import 'tilt.dart';

/// Where a player page was opened from, and who is on it: enough to draw his poster before the server answers.
typedef Opening = ({String from, Face face});

/// Opens the page of a player. [from] names the list, because two lists may show the same player.
Future<void> openPlayer(BuildContext context, Face face, {required String from}) => context.push('/joueurs/${face.id}', extra: (from: from, face: face));

/// The picture that grows from a list into the poster of the page, and back.
class FlyingFace extends StatelessWidget {
  const FlyingFace({super.key, required this.from, required this.face, required this.child});

  /// Null: the picture stays where it is.
  final String? from;
  final Face face;
  final Widget child;

  @override
  Widget build(BuildContext context) => from == null || calm(context)
      ? child
      : Hero(
          tag: '$from ${face.id}',
          flightShuttleBuilder: (_, t, _, _, _) => _Flight(face: face, t: t),
          child: child,
        );
}

/// In the air: the round photo opens and turns into the blue paper on which the dots will gather.
class _Flight extends StatelessWidget {
  const _Flight({required this.face, required this.t});

  final Face face;
  final Animation<double> t;

  @override
  Widget build(BuildContext context) {
    final photo = face.id == null ? null : Services.of(context).pictures.ready(face.id!);
    return AnimatedBuilder(
      animation: t,
      builder: (context, _) => LayoutBuilder(
        builder: (context, box) => ClipRRect(
          borderRadius: BorderRadius.circular(box.biggest.shortestSide / 2 * (1 - t.value)),
          child: Stack(
            fit: StackFit.expand,
            children: [
              ColoredBox(color: Color.lerp(Night.raised, Night.paper, t.value)!),
              if (photo != null) Image.memory(photo, fit: BoxFit.cover, alignment: const Alignment(0, -0.7), gaplessPlayback: true, excludeFromSemantics: true),
              ColoredBox(color: Night.paper.withValues(alpha: const Interval(0.35, 1).transform(clampDouble(t.value, 0, 1)))),
            ],
          ),
        ),
      ),
    );
  }
}
