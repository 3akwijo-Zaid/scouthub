import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../observations/observation_card.dart';

typedef _File = ({Player player, SeasonLine? season, String? currentSeason, String? statsSeason, TwinResult? twins, List<Observation> observations});

/// One player: his poster with his Statistical Twin under the finger, his season, and what scouts saw.
class PlayerPage extends StatelessWidget {
  const PlayerPage({super.key, required this.id});

  final int id;

  Future<_File> _load(ApiClient api) async {
    // the page lives without its extras: no twin for goalkeepers, no season before the update
    Future<T?> extra<T>(Future<T> work) async {
      try {
        return await work;
      } on ApiError {
        return null;
      }
    }

    final player = api.get<Json>('/players/$id');
    final extras = Future.wait([
      extra(api.get<Json>('/players/$id/seasons')),
      extra(api.get<Json>('/twins/players/$id', query: {'limit': 1, 'excludeOwnClub': true})),
      extra(api.get<Json>('/observations', query: {'playerId': id, 'size': 10})),
    ]);
    final found = Player.fromJson(await player);
    final [seasons, twins, seen] = await extras;
    final current = seasons?['currentSeason'] as String?;
    final lines = [for (final s in seasons?['seasons'] as List? ?? const []) SeasonLine.fromJson(s as Json)];
    return (
      player: found,
      season: lines.where((l) => l.season == current).firstOrNull,
      currentSeason: current,
      statsSeason: seasons?['statsSeason'] as String?,
      twins: twins == null ? null : TwinResult.fromJson(twins),
      observations: [for (final o in seen?['content'] as List? ?? const []) Observation.fromJson(o as Json)],
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    return Scaffold(
      body: Loader<_File>(
        load: () => _load(services.api),
        refresh: services.outbox,
        builder: (context, data, reload) => RefreshIndicator(onRefresh: reload, color: Night.accent, backgroundColor: Night.raised, child: _Content(data)),
      ),
    );
  }
}

class _Content extends StatelessWidget {
  const _Content(this.data);

  final _File data;

  @override
  Widget build(BuildContext context) {
    final p = data.player, twin = data.twins?.twin, height = MediaQuery.sizeOf(context).height;
    return Stack(
      children: [
        ListView(
          padding: EdgeInsets.only(bottom: 110 + MediaQuery.paddingOf(context).bottom),
          children: [
            SizedBox(height: (height * 0.62).clamp(380, 620), child: _cover(p, twin)),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _identity(p),
                  if (data.currentSeason != null) Rise(order: 1, child: _season()),
                  if (twin != null) Rise(order: 2, child: _twin(context, twin, data.twins!.strengths)),
                  if (data.twins != null) Rise(order: 3, child: _profile(data.twins!)),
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
                      child: FilledButton.icon(
                        onPressed: () => context.push('/observer', extra: p),
                        icon: const Icon(Icons.edit_note_rounded),
                        label: const Text('Observer ce joueur'),
                      ),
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

  Widget _cover(Player p, Twin? twin) => Stack(
    fit: StackFit.expand,
    children: [
      Poster(face: (id: p.id, name: p.name), twin: twin == null ? null : (id: twin.player.id, name: twin.player.name), gap: 7),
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
              StretchTitle(p.name, size: 48, maxLines: 3),
              const SizedBox(height: 8),
              Text([f.role(p.role), ?p.club].where((s) => s.isNotEmpty).join(', '), style: type(17, weight: 640)),
            ],
          ),
        ),
      ),
    ],
  );

  Widget _identity(Player p) => Padding(
    padding: const EdgeInsets.only(top: 14),
    child: Wrap(
      spacing: 26,
      runSpacing: 14,
      children: [
        if (p.age != null) _fact('Âge', '${p.age} ans'),
        _fact('Valeur', p.marketValue == null ? 'Inconnue' : f.money(p.marketValue)),
        if (p.league != null) _fact('Championnat', f.league(p.league)),
        if (p.nationality != null) _fact('Nationalité', p.nationality!),
        if (p.heightCm != null) _fact('Taille', '${p.heightCm} cm'),
      ],
    ),
  );

  Widget _fact(String label, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    children: [Text(label, style: type(13, color: Night.muted)), Text(value, style: type(16, weight: 760))],
  );

  Widget _season() {
    final s = data.season, label = data.currentSeason!.replaceFirst('-', '–'), keeper = data.player.position == 'Goalkeeper';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionTitle('Saison $label'),
        if (s == null)
          Text('Il n’a pas joué dans les cinq grands championnats cette saison.', style: type(15, color: Night.muted, height: 1.45))
        else
          Panel(
            child: Wrap(
              spacing: 28,
              runSpacing: 18,
              children: [
                _count(s.matches, 'matchs'),
                _count(s.minutes, 'minutes'),
                if (!keeper) ...[_count(s.goals, 'buts'), _count(s.assists, 'passes'), _count(s.shots, 'tirs'), _count(s.tacklesWon, 'tacles'), _count(s.interceptions, 'interceptions')],
              ],
            ),
          ),
      ],
    );
  }

  Widget _count(int? value, String label) => value == null
      ? const SizedBox.shrink()
      : Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [Text(f.thousands(value), style: display(30, width: 92)), const SizedBox(height: 3), Text(label, style: type(13, color: Night.muted))],
        );

  Widget _twin(BuildContext context, Twin twin, List<String> strengths) {
    // what makes him special, and that his twin has too; for an ordinary profile, where they are the closest
    final special = twin.gaps.where((g) => strengths.contains(g.key)).toList();
    final close = special.isNotEmpty ? special : ([...twin.gaps]..sort((a, b) => a.lost.compareTo(b.lost)));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionTitle('Son Statistical Twin', note: 'Gardez le doigt sur l’affiche pour le voir.'),
        Panel(
          onTap: () => context.push('/joueurs/${twin.player.id}'),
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
              Text('${special.isEmpty ? 'Là où ils sont les plus proches' : 'Ses points forts, lui puis son Twin'}, par 90 minutes.', style: type(13, color: Night.muted)),
            ],
          ),
        ),
      ],
    );
  }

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
      if (data.observations.isEmpty)
        Text('Personne ne l’a encore observé. Soyez le premier.', style: type(15, color: Night.muted, height: 1.45))
      else
        for (final o in data.observations) Padding(padding: const EdgeInsets.only(bottom: 12), child: ObservationCard(observation: o, showPlayer: false)),
    ],
  );
}
