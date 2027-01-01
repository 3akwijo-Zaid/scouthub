import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/flags.dart';
import '../../core/models.dart';
import '../../shared/cut_out.dart';
import '../../shared/flight.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../matches/story.dart';
import '../observations/observation_card.dart';
import '../observations/radar.dart';
import '../seasons/season_story.dart';
import 'player_file.dart';
import 'price_opinion.dart';

/// One player: his poster with his Statistical Twin under the finger, his season, and what scouts saw.
class PlayerPage extends StatefulWidget {
  const PlayerPage({super.key, required this.id, this.opening});

  final int id;
  final Opening? opening;

  @override
  State<PlayerPage> createState() => _PlayerPageState();
}

class _PlayerPageState extends State<PlayerPage> {
  /// The poster drawn before the server answers is the one that stays.
  final _poster = GlobalKey();

  Widget _cover(Face face, {Player? player, Twin? twin}) => SizedBox(
    height: (MediaQuery.sizeOf(context).height * 0.62).clamp(380, 620),
    child: _Cover(
      name: face.name,
      line: player == null ? '' : [f.role(player.role), ?player.club].where((s) => s.isNotEmpty).join(', '),
      poster: KeyedSubtree(
        key: _poster,
        child: FlyingFace(
          from: widget.opening?.from,
          face: face,
          child: Poster(face: face, twin: twin == null ? null : (id: twin.player.id, name: twin.player.name), gap: 7),
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context), opening = widget.opening;
    return Scaffold(
      body: Loader<PlayerFile>(
        load: () => loadPlayer(services.api, widget.id),
        refresh: services.outbox,
        waiting: opening == null ? null : ListView(padding: EdgeInsets.zero, physics: const NeverScrollableScrollPhysics(), children: [_cover(opening.face)]),
        builder: (context, data, reload) => RefreshIndicator(
          onRefresh: reload, color: Night.accent, backgroundColor: Night.raised,
          child: _Content(data, cover: _cover((id: data.player.id, name: data.player.name), player: data.player, twin: data.twins?.twin)),
        ),
      ),
    );
  }
}

class _Content extends StatelessWidget {
  const _Content(this.data, {required this.cover});

  final PlayerFile data;
  final Widget cover;

  @override
  Widget build(BuildContext context) {
    final p = data.player, twin = data.twins?.twin;
    return Stack(
      children: [
        ListView(
          padding: EdgeInsets.only(bottom: 110 + MediaQuery.paddingOf(context).bottom),
          children: [
            cover,
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const OfflineNote(),
                  _identity(p),
                  Story(player: p),
                  if (data.currentSeason != null) Rise(order: 1, child: SeasonStory(seasons: data.seasons, current: data.currentSeason!, keeper: p.position == 'Goalkeeper')),
                  if (twin != null) Rise(order: 2, child: _twin(context, twin, data.twins!.strengths)),
                  if (data.twins != null) Rise(order: 3, child: _profile(data.twins!)),
                  if (data.twins != null && p.league != null) Rise(order: 4, child: _throw(context, p)),
                  Rise(order: 5, child: PriceOpinion(player: p)),
                  Rise(order: 6, child: _further(context, p)),
                  _seen(),
                ],
              ),
            ),
          ],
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
                    Expanded(
                      child: twin != null && isHeir(data.twins!)
                          // nobody goes to the stadium to discover a star: his page leads to the one to discover
                          ? FilledButton.icon(onPressed: () => context.push('/joueurs/${twin.player.id}'), icon: const Icon(Icons.north_east_rounded), label: const Text('Voir sa relève'))
                          : FilledButton.icon(onPressed: () => context.push('/observer', extra: p), icon: const Icon(Icons.edit_note_rounded), label: const Text('Observer ce joueur')),
                    ),
                    const SizedBox(width: 12),
                    FollowButton(playerId: p.id, name: p.name),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _identity(Player p) => Padding(
    padding: const EdgeInsets.only(top: 14),
    child: Wrap(
      spacing: 26,
      runSpacing: 14,
      children: [
        if (p.age != null) _fact('Âge', '${p.age} ans'),
        if (p.marketValue == null && p.estimate != null) _fact('Valeur estimée', f.money(p.estimate)) else _fact('Valeur', p.marketValue == null ? 'Inconnue' : f.money(p.marketValue)),
        if (p.shirt != null) _fact('Numéro', '${p.shirt}'),
        if (p.league != null) _fact('Championnat', f.league(p.league)),
        if (p.nationality != null) _fact('Nationalité', [flag(p.nationality), p.nationality!].where((s) => s.isNotEmpty).join(' ')),
        if (p.heightCm != null) _fact('Taille', '${p.heightCm} cm'),
      ],
    ),
  );

  Widget _fact(String label, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [Text(label, style: type(13, color: Night.muted)), Text(value, style: type(16, weight: 760))],
  );

  Widget _twin(BuildContext context, Twin twin, List<String> strengths) {
    // what makes him special, and that his twin has too; for an ordinary profile, where they are the closest
    final special = twin.gaps.where((g) => strengths.contains(g.key)).toList();
    final close = special.isNotEmpty ? special : ([...twin.gaps]..sort((a, b) => a.lost.compareTo(b.lost)));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle(
          isHeir(data.twins!) ? 'Sa relève a ${twin.player.age} ans' : 'Son Statistical Twin',
          // One to watch compares this season's figures with older players: say which season this one uses
          note: isHeir(data.twins!)
              ? 'Il joue déjà comme lui. Gardez le doigt sur l’affiche pour le voir apparaître.'
              : '${data.statsSeason == null ? 'Tous âges confondus.' : 'Sur la saison ${data.statsSeason!.replaceFirst('-', '–')}, tous âges confondus.'} Gardez le doigt sur l’affiche pour le voir.',
        ),
        Panel(
          onTap: () => context.push('/joueurs/${data.player.id}/twin'),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Avatar(face: (id: twin.player.id, name: twin.player.name), size: 64),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(twin.player.name, style: display(23)),
                        const SizedBox(height: 4),
                        Text([?twin.player.club, f.money(twin.player.marketValue)].join(', '), style: type(14, color: Night.muted)),
                      ],
                    ),
                  ),
                  Text('${f.decimal(twin.score, 0)} %', style: display(28, color: Night.accent, width: 90)),
                ],
              ),
              const SizedBox(height: 14),
              for (final g in close.take(3))
                Padding(
                  padding: const EdgeInsets.only(top: 5),
                  child: Row(
                    children: [
                      Expanded(child: Text(g.label, style: type(14.5))),
                      Text('${f.decimal(g.mine, 2)} et ${f.decimal(g.his, 2)}', style: type(14.5, weight: 760)),
                    ],
                  ),
                ),
              const SizedBox(height: 8),
              Text('${special.isEmpty ? 'Là où ils sont les plus proches' : 'Ses points forts, lui puis ${isHeir(data.twins!) ? 'sa relève' : 'son Twin'}'}, par 90 minutes.', style: type(13, color: Night.muted)),
              const SizedBox(height: 14),
              Row(
                children: [
                  const Icon(Icons.compare_arrows_rounded, color: Night.accent),
                  const SizedBox(width: 8),
                  Expanded(child: Text('Les mettre face à face', style: type(15.5, weight: 760, color: Night.accent))),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _throw(BuildContext context, Player p) => Padding(
    padding: const EdgeInsets.only(top: 34),
    child: Semantics(
      button: true,
      label: 'Transfert virtuel : le lancer dans un autre championnat',
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => context.push('/joueurs/${p.id}/transfert'),
        child: SizedBox(
          height: 132,
          child: Stack(
            children: [
              const Positioned.fill(child: CustomPaint(painter: _ThrowPainter())),
              Positioned(left: 0, bottom: 0, child: CutOut(face: (id: p.id, name: p.name), size: 96)),
              Positioned(
                left: 108, right: 0, bottom: 6,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Lancez-le dans un autre championnat', style: display(23, width: 100).copyWith(height: 1)),
                    const SizedBox(height: 7),
                    Text('Et voyez où sa saison le classerait.', style: type(14, color: Night.muted)),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );

  /// Where his page leads: another player, his team, his place on the map.
  Widget _further(BuildContext context, Player p) => Padding(
    padding: const EdgeInsets.only(top: 26),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (p.position != 'Goalkeeper') _way(context, Icons.compare_arrows_rounded, 'Le mettre face à un autre', 'À la saison de votre choix', '/joueurs/${p.id}/duel'),
        if (p.clubId != null && p.league != null) _way(context, Icons.shield_rounded, 'Son club', p.club ?? '', '/clubs/${p.clubId}?nom=${Uri.encodeQueryComponent(p.club ?? '')}'),
        if (p.position != 'Goalkeeper') _way(context, Icons.scatter_plot_rounded, 'Sa place dans la Player Galaxy', 'Qui joue comme lui', '/galaxy?joueur=${p.id}'),
        if (p.position != 'Goalkeeper') _way(context, Icons.swap_horiz_rounded, 'S’il partait', 'Qui le remplace, avec votre budget', '/joueurs/${p.id}/remplacer'),
        if (p.position != 'Goalkeeper') _way(context, Icons.auto_awesome_rounded, 'Trouver sa relève', 'Le jeune qui joue déjà comme lui', '/releve?joueur=${p.id}'),
        _way(context, Icons.menu_book_rounded, 'Ses rapports de scouting', 'Ce que les scouts ont écrit sur lui', '/joueurs/${p.id}/rapports?nom=${Uri.encodeQueryComponent(p.name)}'),
      ],
    ),
  );

  Widget _way(BuildContext context, IconData icon, String title, String note, String path) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Panel(
      padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
      onTap: () => context.push(path),
      child: Row(
        children: [
          Icon(icon, color: Night.accent, size: 26),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [Text(title, style: type(16, weight: 760)), if (note.isNotEmpty) Text(note, style: type(13.5, color: Night.muted, height: 1.35))],
            ),
          ),
          const Icon(Icons.chevron_right_rounded, color: Night.muted),
        ],
      ),
    ),
  );

  Widget _profile(TwinResult result) {
    final known = result.profile.where((m) => m.percentile != null).toList()..sort((a, b) => b.percentile!.compareTo(a.percentile!));
    if (known.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle('Son profil', note: 'Rang sur 100 parmi les ${result.peers.toLowerCase()}, par 90 minutes${data.statsSeason == null ? '' : ', saison ${data.statsSeason!.replaceFirst('-', '–')}'}.'),
        Panel(child: Column(children: [for (final m in known) Bar(label: m.label, value: m.percentile!, strong: result.strengths.contains(m.key))])),
      ],
    );
  }

  Widget _seen() => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const SectionTitle('Vu au stade'),
      if (data.marks.voters > 0 || data.marks.mine.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child: MarksCompared(marks: data.marks)),
      if (data.observations.isEmpty)
        Text('Personne ne l’a encore observé. Soyez le premier.', style: type(15, color: Night.muted, height: 1.45))
      else
        // marks alone are already in the average
        for (final o in data.observations.where(worthReading)) Padding(padding: const EdgeInsets.only(bottom: 12), child: ObservationCard(observation: o, showPlayer: false)),
    ],
  );
}

/// The poster, his name over it, and the way back.
class _Cover extends StatelessWidget {
  const _Cover({required this.name, required this.line, required this.poster});

  final String name, line;
  final Widget poster;

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      poster,
      const IgnorePointer(
        child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x000B1120), Night.bg], stops: [0.45, 1]))),
      ),
      Positioned(
        top: 0, left: 8,
        child: SafeArea(
          child: Builder(
            builder: (context) => IconButton(
              tooltip: 'Retour', onPressed: () => context.pop(), icon: const Icon(Icons.arrow_back_rounded, color: Night.fg),
              style: IconButton.styleFrom(backgroundColor: Night.bg, fixedSize: const Size(48, 48)),
            ),
          ),
        ),
      ),
      Positioned(
        left: 18, right: 18, bottom: 6,
        child: IgnorePointer(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              StretchTitle(name, size: 48, maxLines: 3),
              const SizedBox(height: 8),
              Text(line, style: type(17, weight: 640)),
            ],
          ),
        ),
      ),
    ],
  );
}

/// The curve of a throw, from his head to the far corner.
class _ThrowPainter extends CustomPainter {
  const _ThrowPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final a = Offset(48, size.height * 0.34), b = Offset(size.width * 0.5, -size.height * 0.3), c = Offset(size.width - 26, size.height * 0.3);
    for (var i = 0; i <= 26; i++) {
      final t = i / 26, p = a * ((1 - t) * (1 - t)) + b * (2 * t * (1 - t)) + c * (t * t);
      canvas.drawCircle(p, 3.6 - 1.8 * t, Paint()..color = Night.accent.withValues(alpha: 0.25 + 0.75 * t));
    }
    canvas.drawOval(
      Rect.fromCenter(center: c + const Offset(0, 6), width: 46, height: 14),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.4
        ..color = Night.accent,
    );
  }

  @override
  bool shouldRepaint(_ThrowPainter old) => false;
}
