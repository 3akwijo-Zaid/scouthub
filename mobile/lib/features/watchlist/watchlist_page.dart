import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../../shared/ball.dart';
import '../../shared/halftone.dart';
import '../matches/moments.dart';
import '../matches/words.dart';
import 'followed_card.dart';

const _news = {
  'VALUE_UP': 'Sa valeur monte',
  'VALUE_DOWN': 'Sa valeur baisse',
  'FORM_UP': 'Il produit davantage',
  'FORM_DOWN': 'Il produit moins',
};

/// Followed players, how far the club is with each, and what changed for them.
class WatchlistPage extends StatefulWidget {
  const WatchlistPage({super.key});

  @override
  State<WatchlistPage> createState() => _WatchlistPageState();
}

class _WatchlistPageState extends State<WatchlistPage> {
  Stage? _only;

  @override
  Widget build(BuildContext context) {
    final list = Services.of(context).watchlist;
    return SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Padding(padding: EdgeInsets.fromLTRB(18, 10, 18, 14), child: StretchTitle('Suivis', size: 34)),
          Expanded(
            child: Loader<bool>(
              load: () async {
                await list.load();
                return true;
              },
              builder: (context, _, reload) => ListenableBuilder(
                listenable: list,
                builder: (context, _) => RefreshIndicator(onRefresh: reload, color: Night.accent, backgroundColor: Night.raised, child: _content(context, list.items ?? const [], list.alerts)),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _content(BuildContext context, List<WatchItem> items, List<AlertItem> alerts) {
    if (items.isEmpty && alerts.isEmpty) {
      return ListView(
        children: [
          Empty(
            title: 'Vous ne suivez personne',
            text: 'Faites glisser un joueur vers la droite dans One to watch, ou touchez le maillot sur sa fiche.',
            action: FilledButton(onPressed: () => context.go('/'), child: const Text('Voir One to watch')),
          ),
        ],
      );
    }
    final fresh = [...alerts.where((a) => !a.read), ...alerts.where((a) => a.read)].take(10).toList();
    final stages = [for (final s in Stage.values) (s, items.where((i) => i.status == s).length)].where((s) => s.$2 > 0).toList();
    final only = stages.any((s) => s.$1 == _only) ? _only : null; // the last one may have moved on
    final shown = items.where((i) => only == null || i.status == only).toList();
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 0, 18, 24),
      children: [
        if (fresh.isNotEmpty)
          SizedBox(
            height: 150,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              clipBehavior: Clip.none,
              itemCount: fresh.length,
              separatorBuilder: (_, _) => const SizedBox(width: 10),
              itemBuilder: (context, i) => _alert(context, fresh[i]),
            ),
          ),
        if (items.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 14), child: _ElevenDoor(count: items.length)),
        if (stages.length > 1)
          Padding(
            padding: const EdgeInsets.only(top: 14),
            child: Wrap(
              spacing: 8,
              children: [
                PickChip(label: 'Tous', selected: only == null, onTap: () => setState(() => _only = null)),
                for (final (s, count) in stages) PickChip(label: '${s.label} $count', selected: only == s, onTap: () => setState(() => _only = s)),
              ],
            ),
          ),
        Padding(
          padding: const EdgeInsets.only(top: 14, bottom: 10),
          child: Text('Glissez une carte à droite pour avancer d’une étape, à gauche pour écarter.', style: type(13, color: Night.muted, height: 1.4)),
        ),
        for (final (i, p) in shown.indexed)
          Rise(
            key: ValueKey(p.playerId),
            order: i.clamp(0, 8),
            child: Padding(padding: const EdgeInsets.only(bottom: 8), child: FollowedCard(item: p)),
          ),
      ],
    );
  }

  Widget _alert(BuildContext context, AlertItem alert) {
    if (alert.match != null) return _matchAlert(context, alert);
    final up = alert.kind.endsWith('UP'), color = up ? Night.accent : Night.down;
    return SizedBox(
      width: 210,
      child: Panel(
        color: alert.read ? Night.mist : Night.raised,
        padding: const EdgeInsets.all(15),
        onTap: () {
          attempt(context, () => Services.of(context).watchlist.read(alert));
          context.push('/joueurs/${alert.playerId}');
        },
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(alert.changePct == null ? '' : f.signed(alert.changePct!), style: display(30, color: color, width: 90))),
                if (!alert.read) Semantics(label: 'Nouvelle alerte', child: Container(width: 10, height: 10, decoration: const BoxDecoration(color: Night.accent, shape: BoxShape.circle))),
              ],
            ),
            const Spacer(),
            Text(alert.playerName ?? '', maxLines: 1, overflow: TextOverflow.ellipsis, style: type(16, weight: 780)),
            Text('${_news[alert.kind] ?? 'Changement'}, ${f.day(alert.createdAt)}', maxLines: 2, overflow: TextOverflow.ellipsis, style: type(13, color: Night.muted, height: 1.35)),
          ],
        ),
      ),
    );
  }
}

/// The news of a match: a goal and a card are seen again full screen, the rest leads to the player or to the matches.
Widget _matchAlert(BuildContext context, AlertItem alert) {
  final m = alert.match!, name = alert.playerName ?? f.club(alert.club);
  return SizedBox(
    width: 230,
    child: Panel(
      color: alert.read ? Night.mist : Night.raised,
      padding: const EdgeInsets.all(15),
      onTap: () {
        attempt(context, () => Services.of(context).watchlist.read(alert));
        if (alert.moment) {
          showMoments(context, [alert]);
        } else if (alert.playerId != null) {
          context.push('/joueurs/${alert.playerId}');
        } else {
          context.go('/matchs');
        }
      },
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (alert.playerId != null) Avatar(face: (id: alert.playerId, name: name), size: 42) else Crest(clubId: m.atHome ? m.homeId : m.awayId, name: name, size: 42),
              const Spacer(),
              if (alert.kind == 'YELLOW' || alert.kind == 'RED')
                Transform.rotate(angle: 0.16, child: Container(width: 21, height: 30, decoration: BoxDecoration(color: alert.kind == 'RED' ? const Color(0xFFEF323C) : const Color(0xFFFACC15), borderRadius: BorderRadius.circular(3))))
              else if (alert.kind == 'GOAL')
                const BallIcon(size: 32)
              else
                Text(m.played ? '${m.homeGoals}–${m.awayGoals}' : 'Bientôt', style: m.played ? display(24) : type(13.5, weight: 720, color: Night.accent)),
              if (!alert.read) Padding(padding: const EdgeInsets.only(left: 8), child: Semantics(label: 'Nouvelle alerte', child: Container(width: 10, height: 10, decoration: const BoxDecoration(color: Night.accent, shape: BoxShape.circle)))),
            ],
          ),
          const Spacer(),
          Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(16, weight: 780)),
          Text(sentence(alert), maxLines: 2, overflow: TextOverflow.ellipsis, style: type(13, color: Night.muted, height: 1.35)),
        ],
      ),
    ),
  );
}

/// The way to the stadium: a piece of pitch under a floodlight.
class _ElevenDoor extends StatelessWidget {
  const _ElevenDoor({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: 'Composer votre onze',
    excludeSemantics: true,
    child: GestureDetector(
      onTap: () => context.push('/onze'),
      child: SizedBox(
        height: 104,
        child: Stack(
          fit: StackFit.expand,
          children: [
            const CustomPaint(painter: _PitchPainter()),
            Align(
              alignment: const Alignment(0, 0.1),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const StretchTitle('Entrez sur le terrain', size: 25),
                  const SizedBox(height: 6),
                  Text('Placez ${count == 1 ? 'votre joueur' : 'vos $count joueurs'} avec le doigt', style: type(14, weight: 600)),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _PitchPainter extends CustomPainter {
  const _PitchPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    Offset at(double x, double y) => Offset(w / 2 + (x - 0.5) * w * (0.62 + 0.38 * y), h * y);
    final grass = Path()..addPolygon([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], true);
    canvas
      ..drawPath(grass, Paint()..shader = const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF0B2E22), Color(0xFF14593F)]).createShader(Offset.zero & size))
      ..save()
      ..clipPath(grass);
    for (var i = 0; i < 6; i += 2) {
      canvas.drawPath(Path()..addPolygon([at(i / 6, 0), at((i + 1) / 6, 0), at((i + 1) / 6, 1), at(i / 6, 1)], true), Paint()..color = const Color(0x0DFFFFFF));
    }
    final chalk = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..color = const Color(0x66FFFFFF);
    canvas
      ..drawLine(at(0, 0.5), at(1, 0.5), chalk)
      ..drawOval(Rect.fromCenter(center: at(0.5, 0.5), width: w * 0.3, height: h * 0.62), chalk)
      ..drawRect(Offset.zero & size, Paint()..shader = RadialGradient(center: const Alignment(-0.7, -1.3), radius: 1.3, colors: [const Color(0xFFEAFFF2).withValues(alpha: 0.34), const Color(0x00EAFFF2)]).createShader(Offset.zero & size))
      ..restore()
      ..drawPath(grass, chalk);
  }

  @override
  bool shouldRepaint(_PitchPainter old) => false;
}
