import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';
import '../players/player_file.dart';
import 'share_card.dart';

/// A player and his Statistical Twin on one poster. The line between them follows the thumb: whoever gains ground
/// takes over the names and the figures below.
class TwinPage extends StatelessWidget {
  const TwinPage({super.key, required this.id});

  final int id;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Loader<TwinResult>(
      load: () async {
        final api = Services.of(context).api;
        return loadTwin(api, Player.fromJson(await api.kept<Json>('/players/$id')));
      },
      builder: (context, result, _) => result.twin == null
          ? Empty(
              title: 'Personne ne joue comme lui',
              text: 'Aucun joueur d’un autre club n’a un profil assez proche cette saison.',
              action: FilledButton(onPressed: () => context.pop(), child: const Text('Revenir à sa fiche')),
            )
          : Duel(
              left: result.target,
              right: result.twin!.player,
              gaps: result.twin!.gaps,
              strengths: result.strengths,
              header: _score(context, result.twin!),
              actions: [
                FilledButton.icon(onPressed: () => showShareCard(context, result), icon: const Icon(Icons.ios_share_rounded), label: const Text('Partager')),
                OutlinedButton(
                  onPressed: () => context.push(isHeir(result) ? '/releve?joueur=${result.target.id}' : '/joueurs/${result.twin!.player.id}'),
                  child: Text(isHeir(result) ? 'Sa relève' : 'Voir son Twin'),
                ),
              ],
            ),
    ),
  );

  Widget _score(BuildContext context, Twin twin) => Row(
    children: [
      TweenAnimationBuilder<double>(
        tween: Tween(begin: calm(context) ? twin.score : 0, end: twin.score),
        duration: const Duration(milliseconds: 1100),
        curve: Curves.easeOutCubic,
        builder: (_, score, _) => Text('${f.decimal(score, 0)} %', style: display(58, color: Night.accent, width: 100)),
      ),
      const SizedBox(width: 16),
      Expanded(child: Text('de profil commun. Personne ne lui ressemble plus dans un autre club.', style: type(15, color: Night.muted, height: 1.4))),
    ],
  );
}

/// The poster cut in two and the figures under it, for any two players.
class Duel extends StatefulWidget {
  const Duel({super.key, required this.left, required this.right, required this.gaps, required this.header, required this.actions, this.strengths = const []});

  final Player left, right;
  final List<Gap> gaps;

  /// Keys of the figures that make the first one special.
  final List<String> strengths;
  final Widget header;

  /// Two buttons at the bottom.
  final List<Widget> actions;

  @override
  State<Duel> createState() => _DuelState();
}

class _DuelState extends State<Duel> with SingleTickerProviderStateMixin {
  static const _edge = 0.06;

  /// Part of the width that belongs to the player: 1 is him alone, 0 is his twin alone.
  late final _line = AnimationController(vsync: this, value: 1 - _edge, lowerBound: _edge, upperBound: 1 - _edge, duration: const Duration(milliseconds: 1100));

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (calm(context)) {
        _line.value = 0.5;
      } else {
        _line.animateTo(0.5, curve: Curves.easeInOutCubicEmphasized); // the twin comes in from the right
      }
    });
  }

  @override
  void dispose() {
    _line.dispose();
    super.dispose();
  }

  void _move(double by) {
    final before = _line.value;
    _line.value = before + by;
    if ((before < 0.5) != (_line.value < 0.5)) HapticFeedback.selectionClick();
  }

  @override
  Widget build(BuildContext context) {
    final his = widget.left, twin = widget.right;
    return Stack(
      children: [
        ListView(
          padding: EdgeInsets.only(bottom: 110 + MediaQuery.paddingOf(context).bottom),
          children: [
            SizedBox(height: (MediaQuery.sizeOf(context).height * 0.54).clamp(320, 560), child: _faces(his, twin)),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 18, 18, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const OfflineNote(),
                  widget.header,
                  const SectionTitle('Chiffre contre chiffre', note: 'Par 90 minutes. Déplacez la ligne entre les deux visages.'),
                  for (final (i, g) in widget.gaps.indexed)
                    Rise(
                      order: i.clamp(0, 6),
                      child: _Row(line: _line, label: g.label, mine: g.mine, his: g.his, strong: widget.strengths.contains(g.key), names: (his.name, twin.name)),
                    ),
                ],
              ),
            ),
          ],
        ),
        Positioned(
          top: 0, left: 8,
          child: SafeArea(
            child: IconButton(
              tooltip: 'Retour', onPressed: () => context.pop(), icon: const Icon(Icons.arrow_back_rounded, color: Night.fg),
              style: IconButton.styleFrom(backgroundColor: Night.bg, fixedSize: const Size(48, 48)),
            ),
          ),
        ),
        Positioned(
          left: 0, right: 0, bottom: 0,
          child: DecoratedBox(
            decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Night.bg], stops: [0, 0.55])),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 26, 18, 12),
                child: Row(
                  children: [
                    for (final (i, action) in widget.actions.indexed) ...[if (i > 0) const SizedBox(width: 12), Expanded(child: action)],
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _faces(Player his, Player twin) => LayoutBuilder(
    builder: (context, box) => AnimatedBuilder(
      animation: _line,
      // the posters are built once: only the cut between them moves
      child: Poster(face: (id: his.id, name: his.name), gap: 7),
      builder: (context, front) {
        final at = _line.value, x = box.maxWidth * at;
        return Semantics(
          slider: true,
          label: 'Ligne entre ${his.name} et ${twin.name}',
          value: '${(at * 100).round()} % pour ${his.name}',
          increasedValue: '${((at + 0.1).clamp(0, 1) * 100).round()} %',
          decreasedValue: '${((at - 0.1).clamp(0, 1) * 100).round()} %',
          onIncrease: () => _move(0.1),
          onDecrease: () => _move(-0.1),
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onHorizontalDragUpdate: (e) => _move(e.delta.dx / box.maxWidth),
            child: Stack(
              fit: StackFit.expand,
              children: [
                Poster(key: const ValueKey('twin'), face: (id: twin.id, name: twin.name), paper: Night.accent, gap: 7),
                ClipRect(key: const ValueKey('him'), clipper: _Before(at), child: front),
                Positioned(left: x - 2, top: 0, bottom: 0, width: 4, child: const ColoredBox(color: Night.fg)),
                // over the line: it fades out before the names
                const IgnorePointer(
                  child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Night.bg], stops: [0.5, 0.88]))),
                ),
                Positioned(
                  left: x - 26, top: box.maxHeight * 0.46, width: 52, height: 52,
                  child: const DecoratedBox(
                    decoration: BoxDecoration(color: Night.fg, shape: BoxShape.circle),
                    child: Icon(Icons.compare_arrows_rounded, color: Night.bg, size: 28),
                  ),
                ),
                Positioned(
                  left: 18, right: 18, bottom: 4,
                  child: IgnorePointer(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Expanded(child: _name(his, at, TextAlign.left)),
                        const SizedBox(width: 14),
                        Expanded(child: _name(twin, 1 - at, TextAlign.right)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );

  /// The name widens with the ground its owner holds.
  Widget _name(Player p, double share, TextAlign align) => Column(
    crossAxisAlignment: align == TextAlign.left ? CrossAxisAlignment.start : CrossAxisAlignment.end,
    mainAxisSize: MainAxisSize.min,
    children: [
      Text(p.name, textAlign: align, maxLines: 3, overflow: TextOverflow.ellipsis, style: display(25, width: lerpDouble(64, 112, share)!)),
      const SizedBox(height: 6),
      Text([?p.club, if (p.marketValue != null) f.money(p.marketValue)].join(', '), textAlign: align, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(13.5, color: Night.muted, height: 1.3)),
    ],
  );
}

class _Before extends CustomClipper<Rect> {
  const _Before(this.at);

  final double at;

  @override
  Rect getClip(Size size) => Rect.fromLTWH(0, 0, size.width * at, size.height);

  @override
  bool shouldReclip(_Before old) => old.at != at;
}

/// One statistic, him on the left and his twin on the right, pulled like a rope.
class _Row extends StatelessWidget {
  const _Row({required this.line, required this.label, required this.mine, required this.his, required this.strong, required this.names});

  final Animation<double> line;
  final String label;
  final double mine, his;

  /// One of the things that make him special.
  final bool strong;
  final (String, String) names;

  @override
  Widget build(BuildContext context) {
    final share = mine + his == 0 ? 0.5 : (mine / (mine + his)).clamp(0.04, 0.96);
    return Semantics(
      label: '$label : ${names.$1} ${f.decimal(mine, 2)}, ${names.$2} ${f.decimal(his, 2)}',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(
          children: [
            AnimatedBuilder(
              animation: line,
              builder: (context, _) => Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  SizedBox(width: 78, child: _figure(mine, line.value, TextAlign.left)),
                  Expanded(child: Text(label, textAlign: TextAlign.center, style: type(14, weight: strong ? 760 : 500, color: strong ? Night.fg : Night.muted, height: 1.2))),
                  SizedBox(width: 78, child: _figure(his, 1 - line.value, TextAlign.right)),
                ],
              ),
            ),
            const SizedBox(height: 7),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0.5, end: share),
                duration: calm(context) ? Duration.zero : const Duration(milliseconds: 900),
                curve: Curves.easeOutBack,
                builder: (context, t, _) {
                  final left = (t.clamp(0.02, 0.98) * 1000).round();
                  return SizedBox(
                    height: 8,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Expanded(flex: left, child: const ColoredBox(color: Color(0xFF7C9BE6))),
                        const SizedBox(width: 3),
                        Expanded(flex: 1000 - left, child: const ColoredBox(color: Night.accent)),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _figure(double value, double share, TextAlign align) => SizedBox(
    height: 30,
    child: FittedBox(
      fit: BoxFit.scaleDown,
      alignment: align == TextAlign.left ? Alignment.centerLeft : Alignment.centerRight,
      child: Text(f.decimal(value, 2), style: type(lerpDouble(16, 27, share)!, weight: lerpDouble(520, 860, share)!, width: lerpDouble(80, 114, share)!)),
    ),
  );
}
