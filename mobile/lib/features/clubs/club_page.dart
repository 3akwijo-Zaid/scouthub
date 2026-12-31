import 'dart:math';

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
import '../matches/followed_clubs.dart';

/// A club in figures: its players from the youngest to the oldest, each one as tall as his price.
class ClubPage extends StatelessWidget {
  const ClubPage({super.key, required this.id, required this.name});

  final int id;
  final String name;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Loader<Json>(
      load: () => Services.of(context).api.kept<Json>('/dashboards/clubs/$id'),
      builder: (context, data, _) {
        final club = data['club'] as Json;
        final squad = [for (final p in data['squad'] as List) Player.fromJson(p as Json)];
        final limit = DateTime.tryParse(data['expiringBefore'] as String? ?? '');
        final ending = [for (final p in squad) if (p.contract != null && limit != null && p.contract!.isBefore(limit)) p]..sort((a, b) => a.contract!.compareTo(b.contract!));
        final rank = (club['valueRank'] as num?)?.toInt(), age = (club['averageAge'] as num?)?.toDouble();
        return ListView(
          padding: EdgeInsets.fromLTRB(18, MediaQuery.paddingOf(context).top + 4, 18, 30 + MediaQuery.paddingOf(context).bottom),
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/clubs'), icon: const Icon(Icons.arrow_back_rounded)),
            ),
            StretchTitle(club['name'] as String? ?? name, size: 38),
            const SizedBox(height: 8),
            Text(
              [if (club['league'] != null) f.league(club['league'] as String), if (rank != null) rank == 1 ? 'effectif le plus cher du championnat' : '${rank}e effectif le plus cher sur ${club['leagueClubs']}'].join(', '),
              style: type(15.5, color: Night.muted, height: 1.4),
            ),
            const SizedBox(height: 22),
            Wrap(
              spacing: 30,
              runSpacing: 18,
              children: [
                _fact(f.money((club['squadValue'] as num?)?.toInt()), 'valeur connue'),
                _fact('${club['players']}', 'joueurs'),
                if (age != null) _fact('${f.decimal(age)} ans', 'en moyenne'),
                _fact('${club['under23']}', 'de moins de 23 ans'),
              ],
            ),
            const SizedBox(height: 22),
            FilledButton.icon(
              onPressed: () => context.push('/clubs/$id/onze?nom=${Uri.encodeQueryComponent(club['name'] as String? ?? name)}'),
              icon: const Icon(Icons.stadium_rounded),
              label: const Text('Voir le onze'),
            ),
            const SizedBox(height: 10),
            FollowClubButton(id: id, name: club['name'] as String? ?? name),
            if (squad.any((p) => p.age != null)) ...[
              const SectionTitle('Du plus jeune au plus âgé', note: 'Passez le doigt sur les joueurs. Plus la barre est haute, plus il vaut cher.'),
              Skyline(squad: squad),
            ],
            if (ending.isNotEmpty) ...[
              SectionTitle('Bientôt libres', note: limit == null ? null : 'Leur contrat se termine avant le ${f.day(limit)}.'),
              for (final p in ending.take(8)) _ending(context, p),
            ],
          ],
        );
      },
    ),
  );

  Widget _fact(String value, String label) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [Text(value, style: display(27, width: 92)), const SizedBox(height: 3), Text(label, style: type(13, color: Night.muted))],
  );

  Widget _ending(BuildContext context, Player p) => InkWell(
    borderRadius: BorderRadius.circular(14),
    onTap: () => context.push('/joueurs/${p.id}'),
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 9),
      child: Row(
        children: [
          Avatar(face: (id: p.id, name: p.name), size: 46),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(16.5, weight: 740)),
                Text([f.role(p.role), f.money(p.marketValue)].where((s) => s.isNotEmpty).join(', '), style: type(13.5, color: Night.muted)),
              ],
            ),
          ),
          Text(f.day(p.contract!), style: type(14, weight: 680)),
        ],
      ),
    ),
  );
}

/// The squad as a row of towers under the finger.
class Skyline extends StatefulWidget {
  const Skyline({super.key, required this.squad});

  final List<Player> squad;

  @override
  State<Skyline> createState() => _SkylineState();
}

class _SkylineState extends State<Skyline> {
  late final List<Player> _row = [for (final p in widget.squad) if (p.age != null) p]..sort((a, b) => a.age != b.age ? a.age!.compareTo(b.age!) : (b.marketValue ?? 0).compareTo(a.marketValue ?? 0));
  // the most expensive one is worth stopping at
  late int _at = _row.indexed.reduce((a, b) => (b.$2.marketValue ?? 0) > (a.$2.marketValue ?? 0) ? b : a).$1;

  void _touch(double x, double width) {
    final next = (x / width * _row.length).floor().clamp(0, _row.length - 1);
    if (next == _at) return;
    HapticFeedback.selectionClick();
    setState(() => _at = next);
  }

  @override
  Widget build(BuildContext context) {
    final p = _row[_at];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          button: true,
          label: 'Ouvrir la fiche de ${p.name}',
          child: InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: () => context.push('/joueurs/${p.id}'),
            child: Row(
              children: [
                Avatar(key: ValueKey(p.id), face: (id: p.id, name: p.name), size: 62),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: display(21, width: 100)),
                      const SizedBox(height: 5),
                      Text('${p.age} ans, ${f.money(p.marketValue).replaceFirst('Valeur', 'valeur')}', style: type(14.5, color: Night.muted)),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right_rounded, color: Night.muted),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        LayoutBuilder(
          builder: (context, box) => Semantics(
            slider: true,
            label: 'Joueurs du plus jeune au plus âgé',
            value: p.name,
            increasedValue: _row[min(_at + 1, _row.length - 1)].name,
            decreasedValue: _row[max(_at - 1, 0)].name,
            onIncrease: () => setState(() => _at = min(_at + 1, _row.length - 1)),
            onDecrease: () => setState(() => _at = max(_at - 1, 0)),
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTapDown: (d) => _touch(d.localPosition.dx, box.maxWidth),
              onHorizontalDragUpdate: (d) => _touch(d.localPosition.dx, box.maxWidth),
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: calm(context) ? 1 : 0, end: 1),
                duration: const Duration(milliseconds: 900),
                curve: Curves.easeOutCubic,
                builder: (_, grown, _) => SizedBox(height: 196, child: CustomPaint(painter: _Towers(_row, _at, grown))),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _Towers extends CustomPainter {
  const _Towers(this.row, this.at, this.grown);

  final List<Player> row;
  final int at;
  final double grown;

  @override
  void paint(Canvas canvas, Size size) {
    final ground = size.height - 26, slot = size.width / row.length;
    final top = row.map((p) => p.marketValue ?? 0).fold(1, max);
    int? written;
    for (final (i, p) in row.indexed) {
      // square root: a player at 5 M€ stays visible next to one at 150
      final share = sqrt((p.marketValue ?? 0) / top);
      final wave = ((grown * 1.6 - i / row.length * 0.6)).clamp(0.0, 1.0);
      final height = max(5.0, (ground - 12) * share * wave), x = slot * i;
      final color = i == at ? Night.fg : p.age! <= 21 ? Night.accent : p.age! >= 30 ? Night.line.withValues(alpha: 0.5) : const Color(0xFF7C9BE6);
      canvas.drawRRect(
        RRect.fromLTRBAndCorners(x + slot * 0.13, ground - height, x + slot * 0.87, ground, topLeft: const Radius.circular(4), topRight: const Radius.circular(4)),
        Paint()..color = color,
      );
      if (p.age != written && (written == null || p.age! % 5 == 0)) {
        final text = TextPainter(text: TextSpan(text: '${p.age} ans', style: type(12, color: Night.muted)), textDirection: TextDirection.ltr)..layout();
        text.paint(canvas, Offset(min(x, size.width - text.width), ground + 7));
      }
      written = p.age;
    }
  }

  @override
  bool shouldRepaint(_Towers old) => old.at != at || old.grown != grown || old.row != row;
}
