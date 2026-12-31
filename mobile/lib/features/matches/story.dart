import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/ball.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';

const _young = 21, _full = 85;

/// One sentence: where he started and where he is.
String headline(List<PlayerMatch> list, {required bool young}) {
  double mean(Iterable<PlayerMatch> l) => l.fold(0, (s, m) => s + m.minutes) / max(1, l.length);
  final first = list.first, last = list.last;
  if (young && list.length > 5 && last.minutes >= first.minutes + 30 && mean(list.skip(list.length - 4)) > mean(list.take(4)) + 15) {
    return 'De ${f.plural(first.minutes, 'minute')} contre ${f.club(first.match.opponent)} à ${last.minutes} contre ${f.club(last.match.opponent)}.';
  }
  final goals = list.fold(0, (s, m) => s + m.goals), passes = list.fold(0, (s, m) => s + m.assists);
  final did = [if (goals > 0) f.plural(goals, 'but'), if (passes > 0) f.plural(passes, 'passe décisive', 'passes décisives')].join(' et ');
  return '${f.plural(list.length, 'match')}, ${f.thousands(list.fold(0, (s, m) => s + m.minutes))} minutes${did.isEmpty ? '' : ', $did'}.';
}

/// The first times worth a word: which match, and what.
Map<int, String> firstTimes(List<PlayerMatch> list) {
  final found = {
    'Premier but': list.indexWhere((m) => m.goals > 0), 'Première passe décisive': list.indexWhere((m) => m.assists > 0), 'Premier match entier': list.indexWhere((m) => m.minutes >= _full),
    'Première apparition': 0,
  };
  final out = <int, String>{};
  for (final MapEntry(key: label, value: at) in found.entries) {
    if (at >= 0) out.putIfAbsent(at, () => label);
  }
  return out;
}

/// Match after match: how long he played, when he scored. The finger goes back in time. For a beginner, these are the only
/// figures there are, and the best ones.
class Story extends StatefulWidget {
  const Story({super.key, required this.player});

  final Player player;

  @override
  State<Story> createState() => _StoryState();
}

class _StoryState extends State<Story> {
  List<PlayerMatch> _list = const [];
  Map<int, String> _marks = const {};
  int? _at;

  bool get _isYoung => (widget.player.age ?? 99) <= _young;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    try {
      final answer = await Services.of(context).api.kept<List<dynamic>>('/matches/players/${widget.player.id}');
      if (!mounted || answer.isEmpty) return;
      final all = [for (final m in answer) PlayerMatch.fromJson(m as Json)];
      // the way of a young player; for the others, the season being played. A phone shows thirty bars
      final list = (_isYoung ? all : all.where((m) => m.season == all.last.season).toList()).toList();
      final shown = list.length > 30 ? list.sublist(list.length - 30) : list;
      setState(() {
        _list = shown;
        _marks = _isYoung && shown.length == all.length ? firstTimes(shown) : const {};
      });
    } on ApiError {
      // the page lives without it
    }
  }

  void _slide(double x, double width) {
    final at = (x / width * _list.length).floor().clamp(0, _list.length - 1);
    if (at == _at) return;
    HapticFeedback.selectionClick();
    setState(() => _at = at);
  }

  @override
  Widget build(BuildContext context) {
    if (_list.isEmpty) return const SizedBox.shrink();
    final at = _at ?? _list.length - 1, now = _list[at], m = now.match, mark = _marks[at];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle(_isYoung ? 'Son histoire' : 'Match après match'),
        Text(headline(_list, young: _isYoung), style: display(31, width: 100).copyWith(height: 1)),
        const SizedBox(height: 16),
        Row(
          children: [
            Crest(clubId: m.atHome ? m.awayId : m.homeId, name: f.club(m.opponent)),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text([?mark, '${now.minutes} min contre ${f.club(m.opponent)}${m.played ? ', ${m.homeGoals}–${m.awayGoals}' : ''}'].join('. '), style: type(15.5, weight: 740, height: 1.3)),
                  Text(
                    [f.nearDay(m.day), if (now.goals > 0) f.plural(now.goals, 'but'), if (now.assists > 0) f.plural(now.assists, 'passe décisive', 'passes décisives')].join(', '),
                    style: type(13.5, color: Night.muted, height: 1.35),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        LayoutBuilder(
          builder: (context, box) => Semantics(
            label: 'Temps de jeu match après match',
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTapDown: (e) => _slide(e.localPosition.dx, box.maxWidth),
              onHorizontalDragUpdate: (e) => _slide(e.localPosition.dx, box.maxWidth),
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: 1),
                duration: const Duration(milliseconds: 900),
                builder: (_, t, _) => CustomPaint(size: Size(box.maxWidth, 170), painter: _BarsPainter(_list, _marks.keys.toSet(), at, t)),
              ),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Text('Une barre par match joué. Passez le doigt dessus pour remonter le temps.', style: type(13, color: Night.muted, height: 1.4)),
      ],
    );
  }
}

class _BarsPainter extends CustomPainter {
  const _BarsPainter(this.list, this.marks, this.at, this.t);

  final List<PlayerMatch> list;
  final Set<int> marks;
  final int at;
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    const head = 26.0;
    final step = size.width / list.length, wide = min(15.0, step * 0.62), floor = size.height - 1;
    canvas.drawLine(Offset(0, floor), Offset(size.width, floor), Paint()..color = Night.line.withValues(alpha: 0.4)..strokeWidth = 1.5);
    for (final (i, m) in list.indexed) {
      final x = step * (i + 0.5), own = Curves.easeOutCubic.transform((t * 1.8 - i / list.length * 0.8).clamp(0, 1));
      if (i > 0 && list[i - 1].season != m.season) {
        for (var y = head; y < floor; y += 9) {
          canvas.drawLine(Offset(x - step / 2, y), Offset(x - step / 2, y + 4), Paint()..color = Night.line.withValues(alpha: 0.45));
        }
      }
      final tall = max(4.0, (floor - head) * min(1, m.minutes / 95) * own);
      final colour = i == at ? Night.fg : marks.contains(i) || m.goals > 0 ? Night.accent : Night.paper;
      canvas.drawRRect(RRect.fromRectAndCorners(Rect.fromLTWH(x - wide / 2, floor - tall, wide, tall), topLeft: Radius.circular(wide * 0.35), topRight: Radius.circular(wide * 0.35)), Paint()..color = colour);
      if (m.goals > 0) drawBall(canvas, Offset(x, floor - tall - 11), min(9.0, step * 0.55 + 2) * own, ballAtRest);
    }
  }

  @override
  bool shouldRepaint(_BarsPainter old) => old.t != t || old.at != at || old.list != list;
}
