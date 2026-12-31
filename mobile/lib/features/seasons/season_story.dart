import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';

/// The blue of the season one compares with; green is the one looked at.
const _then = Color(0xFF7C9BE6);

/// Under this many places, two seasons say the same thing.
const _realChange = 10;

/// The seasons of a player: a wheel to push with the thumb, and each figure slides from one season to the other.
class SeasonStory extends StatefulWidget {
  const SeasonStory({super.key, required this.seasons, required this.current, this.keeper = false});

  /// The latest first.
  final List<SeasonLine> seasons;

  /// The season being played, even if he does not play in it.
  final String current;
  final bool keeper;

  @override
  State<SeasonStory> createState() => _SeasonStoryState();
}

class _SeasonStoryState extends State<SeasonStory> {
  final _wheel = PageController(viewportFraction: 0.44);
  int _at = 0;
  String? _against;

  List<SeasonLine> get _played => [for (final s in widget.seasons) if (s.minutes > 0) s];

  @override
  void dispose() {
    _wheel.dispose();
    super.dispose();
  }

  void _turnTo(int page) {
    HapticFeedback.selectionClick();
    setState(() => _at = page);
  }

  void _go(int page) {
    if (calm(context)) {
      _wheel.jumpToPage(page);
    } else {
      _wheel.animateToPage(page, duration: const Duration(milliseconds: 420), curve: Curves.easeOutBack);
    }
  }

  @override
  Widget build(BuildContext context) {
    final played = _played, now = widget.current.replaceFirst('-', '–');
    if (played.isEmpty) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [SectionTitle('Saison $now'), Text('Il n’a pas joué dans les cinq grands championnats ces dernières saisons.', style: type(15, color: Night.muted, height: 1.45))],
      );
    }
    final season = played[_at.clamp(0, played.length - 1)];
    final others = [for (final s in played) if (s != season && s.ranked) s];
    final other = others.where((s) => s.season == _against).firstOrNull ?? others.firstOrNull;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle(played.length > 1 ? 'Saison par saison' : 'Saison ${season.label}', note: played.length > 1 ? 'Poussez du doigt pour changer de saison.' : null),
        if (played.length > 1) _dial(played),
        if (played.first.season != widget.current)
          Padding(padding: const EdgeInsets.only(bottom: 10), child: Text('Il ne joue pas dans les cinq grands championnats en $now.', style: type(14, color: Night.muted))),
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text([?season.club, if (season.league != null) f.league(season.league)].join(', '), style: type(15, weight: 700)),
              const SizedBox(height: 14),
              Wrap(
                spacing: 28,
                runSpacing: 18,
                children: [
                  _Count(season.matches, 'matchs'),
                  _Count(season.minutes, 'minutes'),
                  if (!widget.keeper) ...[_Count(season.goals, 'buts'), _Count(season.assists, 'passes'), _Count(season.shots, 'tirs'), _Count(season.interceptions, 'interceptions')],
                ],
              ),
            ],
          ),
        ),
        if (!widget.keeper && season.ranked) ...[
          if (others.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 18, bottom: 4),
              child: Wrap(
                spacing: 8,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text('Comparée à', style: type(14.5, color: Night.muted)),
                  for (final s in others) PickChip(label: s.label, selected: s == other, onTap: () => setState(() => _against = s.season)),
                ],
              ),
            ),
          if (other != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(verdict(season, other), style: display(23, width: 100).copyWith(height: 1.08))),
          const SizedBox(height: 16),
          for (final m in season.stats) SeasonTrack(label: m.label, now: m, then: other?.stat(m.key)),
          Text(
            'Par 90 minutes. Rang de 1 à 100 parmi les joueurs de son poste, la même saison${other == null ? '' : '. En vert ${season.label}, en bleu ${other.label}'}.',
            style: type(13, color: Night.muted, height: 1.4),
          ),
        ] else if (!widget.keeper && season.minutes < 450)
          Padding(padding: const EdgeInsets.only(top: 12), child: Text('Moins de 450 minutes : trop peu pour le classer parmi les joueurs de son poste.', style: type(14, color: Night.muted, height: 1.4))),
      ],
    );
  }

  Widget _dial(List<SeasonLine> played) => SizedBox(
    height: 64,
    child: PageView.builder(
      controller: _wheel,
      onPageChanged: _turnTo,
      itemCount: played.length,
      itemBuilder: (context, i) => AnimatedBuilder(
        animation: _wheel,
        builder: (context, _) {
          final page = _wheel.hasClients && _wheel.position.haveDimensions ? _wheel.page! : _at.toDouble();
          final far = (page - i).abs().clamp(0.0, 1.0);
          return Semantics(
            button: true,
            selected: i == _at,
            label: 'Saison ${played[i].label}',
            excludeSemantics: true,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => _go(i),
              child: Center(
                child: FittedBox(
                  child: Text(played[i].label, maxLines: 1, style: display(46 - far * 18, width: 112 - far * 40, color: Color.lerp(Night.accent, Night.muted.withValues(alpha: 0.6), far)!)),
                ),
              ),
            ),
          );
        },
      ),
    ),
  );
}

/// What changed the most from [then] to [now], in words.
String verdict(SeasonLine now, SeasonLine then) {
  final moves = [
    for (final m in now.stats)
      if (m.percentile != null && then.stat(m.key)?.percentile != null) (label: m.label == 'xG' ? 'xG' : m.label.toLowerCase(), change: m.percentile! - then.stat(m.key)!.percentile!),
  ]..sort((a, b) => b.change.compareTo(a.change));
  String list(Iterable<({String label, double change})> some) => some.map((m) => 'les ${m.label}').join(' et ');
  final up = moves.where((m) => m.change >= _realChange).take(2), down = moves.reversed.where((m) => m.change <= -_realChange).take(2);
  final than = 'qu’en ${then.label}';
  if (up.isNotEmpty && down.isNotEmpty) return 'Mieux classé $than pour ${list(up)}. Moins bien pour ${list(down)}.';
  if (up.isNotEmpty) return 'Mieux classé $than pour ${list(up)}.';
  if (down.isNotEmpty) return 'Moins bien classé $than pour ${list(down)}.';
  return 'Le même niveau $than, à son poste.';
}

/// A total that rolls to its new value when the season changes.
class _Count extends StatelessWidget {
  const _Count(this.value, this.label);

  final int? value;
  final String label;

  @override
  Widget build(BuildContext context) => value == null
      ? const SizedBox.shrink()
      : Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            TweenAnimationBuilder<double>(
              tween: Tween(end: value!.toDouble()),
              duration: calm(context) ? Duration.zero : const Duration(milliseconds: 520),
              curve: Curves.easeOutCubic,
              builder: (_, v, _) => Text(f.thousands(v.round()), style: display(30, width: 92)),
            ),
            const SizedBox(height: 3),
            Text(label, style: type(13, color: Night.muted)),
          ],
        );
}

/// One statistic: hollow and blue where he was, full and green where he is.
class SeasonTrack extends StatelessWidget {
  const SeasonTrack({super.key, required this.label, required this.now, this.then});

  final String label;
  final Metric now;
  final Metric? then;

  @override
  Widget build(BuildContext context) {
    final rank = now.percentile, before = then?.percentile, value = now.value ?? 0;
    return Semantics(
      label: '$label : ${f.decimal(value, 2)}${rank == null ? '' : ', rang ${rank.round()} sur 100'}${before == null ? '' : ', contre ${before.round()}'}',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.baseline,
              textBaseline: TextBaseline.alphabetic,
              children: [
                Expanded(child: Text(label, style: type(14.5, weight: 600))),
                if (then?.value != null) Text('${f.decimal(then!.value!, 2)}  ', style: type(13.5, color: _then, weight: 650)),
                Text(f.decimal(value, 2), style: display(21, width: 96)),
              ],
            ),
            const SizedBox(height: 7),
            TweenAnimationBuilder<Offset>(
              tween: Tween(end: Offset(rank ?? 0, before ?? rank ?? 0)),
              duration: calm(context) ? Duration.zero : const Duration(milliseconds: 700),
              curve: Curves.easeOutBack,
              builder: (_, at, _) => SizedBox(height: 22, child: CustomPaint(painter: _Track(rank == null ? null : at.dx, before == null ? null : at.dy))),
            ),
          ],
        ),
      ),
    );
  }
}

class _Track extends CustomPainter {
  const _Track(this.now, this.then);

  final double? now, then;

  @override
  void paint(Canvas canvas, Size size) {
    final y = size.height / 2;
    double x(double rank) => 11 + (size.width - 22) * (rank / 100).clamp(0, 1);
    Paint line(Color color) => Paint()
      ..color = color
      ..strokeWidth = 6
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(Offset(3, y), Offset(size.width - 3, y), line(Night.raised));
    final now = this.now, then = this.then;
    if (now != null && then != null) {
      final change = now - then;
      canvas.drawLine(Offset(x(then), y), Offset(x(now), y), line(change >= _realChange ? Night.accent.withValues(alpha: 0.6) : change <= -_realChange ? Night.down.withValues(alpha: 0.65) : Night.line.withValues(alpha: 0.4)));
      canvas.drawCircle(Offset(x(then), y), 7, Paint()..color = Night.bg);
      canvas.drawCircle(
        Offset(x(then), y), 6.5,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..color = _then,
      );
    }
    if (now != null) {
      canvas.drawCircle(Offset(x(now), y), 12, Paint()..color = Night.bg);
      canvas.drawCircle(Offset(x(now), y), 9, Paint()..color = Night.accent);
    }
  }

  @override
  bool shouldRepaint(_Track old) => old.now != now || old.then != then;
}
