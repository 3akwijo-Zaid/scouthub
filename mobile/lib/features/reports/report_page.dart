import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:share_plus/share_plus.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import 'report_form.dart';
import 'reports.dart';

/// One scouting report: its structure, its player, its PDF, and the author's tools.
class ReportPage extends StatelessWidget {
  const ReportPage({super.key, required this.id});

  final int id;

  @override
  Widget build(BuildContext context) {
    final services = Services.of(context);
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        surfaceTintColor: Colors.transparent,
        leading: IconButton(tooltip: 'Retour', icon: const Icon(Icons.arrow_back_rounded), onPressed: () => context.pop()),
      ),
      body: Loader<ReportDetail>(
        load: () => getReport(services.api, id),
        builder: (context, report, reload) => _Reader(report: report, reload: reload),
      ),
    );
  }
}

class _Reader extends StatefulWidget {
  const _Reader({required this.report, required this.reload});

  final ReportDetail report;
  final Future<void> Function() reload;

  @override
  State<_Reader> createState() => _ReaderState();
}

class _ReaderState extends State<_Reader> {
  var _busy = false;
  final _scroll = ScrollController();
  final _sectionKeys = <int, GlobalKey>{};
  List<ReportSummary>? _related;

  ReportDetail get report => widget.report;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadRelated());
  }

  @override
  void didUpdateWidget(_Reader old) {
    super.didUpdateWidget(old);
    if (old.report.id != report.id || old.report.playerId != report.playerId) {
      _related = null;
      WidgetsBinding.instance.addPostFrameCallback((_) => _loadRelated());
    }
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _loadRelated() async {
    final playerId = report.playerId;
    if (playerId == null) {
      if (mounted) setState(() => _related = const []);
      return;
    }
    try {
      final page = await listReports(Services.of(context).api, playerId: playerId, size: recentReportsSize);
      if (!mounted) return;
      setState(() => _related = page.content.where((r) => r.id != report.id).take(6).toList());
    } catch (_) {
      if (mounted) setState(() => _related = const []);
    }
  }

  void _scrollTo(ReportSection section) {
    final at = _sectionKeys[section.block]?.currentContext;
    if (at == null) return;
    Scrollable.ensureVisible(at, duration: const Duration(milliseconds: 320), curve: Curves.easeOutCubic, alignment: 0.04);
  }

  bool get _canEdit {
    final user = Services.of(context).session.user;
    if (user == null) return false;
    return user.role == 'ADMIN' || (report.authorEmail != null && report.authorEmail == user.email);
  }

  Future<void> _pdf() async {
    final playerId = report.playerId;
    if (playerId == null) return;
    setState(() => _busy = true);
    final pdf = await playerReportPdf(Services.of(context).api, playerId);
    if (!mounted) return;
    setState(() => _busy = false);
    if (pdf == null) {
      toast(context, 'Le rapport PDF n’a pas pu être généré.');
      return;
    }
    await SharePlus.instance.share(
      ShareParams(files: [XFile.fromData(pdf, mimeType: 'application/pdf', name: 'rapport-joueur-$playerId.pdf')]),
    );
  }

  Future<void> _edit() async {
    final saved = await showReportForm(context, playerId: report.playerId, editing: report);
    if (saved == null || !mounted) return;
    toast(context, 'Rapport mis à jour et ré-indexé.');
    await widget.reload();
  }

  Future<void> _remove() async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Supprimer le rapport ?'),
        content: Text('« ${report.title} » sera retiré et ne sera plus interrogé par Copilot.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Annuler')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Supprimer', style: TextStyle(color: Night.down))),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    final api = Services.of(context).api, messenger = ScaffoldMessenger.maybeOf(context), snapshot = report;
    setState(() => _busy = true);
    try {
      await deleteReport(api, snapshot.id);
      if (!mounted) return;
      messenger
        ?..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            content: const Text('Rapport supprimé.'),
            action: SnackBarAction(
              label: 'Annuler',
              onPressed: () async {
                try {
                  await createReport(api, title: snapshot.title, body: snapshot.body, playerId: snapshot.playerId);
                } on ApiError {
                  messenger.showSnackBar(const SnackBar(content: Text('Le rapport n’a pas pu être restauré.')));
                }
              },
            ),
          ),
        );
      context.pop();
    } on ApiError catch (e) {
      if (mounted) {
        setState(() => _busy = false);
        toast(context, e.message);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final sections = reportSections(report.body);
    for (final s in sections) {
      _sectionKeys.putIfAbsent(s.block, GlobalKey.new);
    }
    final related = _related ?? const <ReportSummary>[];
    final author = report.authorEmail?.split('@').first;
    return ListView(
      controller: _scroll,
      padding: const EdgeInsets.fromLTRB(18, 0, 18, 30),
      children: [
        StretchTitle(report.title, size: 32, maxLines: 4),
        const SizedBox(height: 8),
        Text(
          [
            f.day(report.createdAt),
            if (author != null && author.isNotEmpty) 'par $author',
            f.plural(report.chunks, 'passage indexé', 'passages indexés'),
            if (report.updatedAt != null && report.updatedAt != report.createdAt) 'modifié le ${f.day(report.updatedAt!)}',
          ].join(' · '),
          style: type(14, color: Night.muted, height: 1.4),
        ),
        if (report.playerId != null) _PlayerCard(id: report.playerId!),
        if (sections.length > 1) ...[
          const SizedBox(height: 14),
          Semantics(
            label: 'Sommaire du rapport',
            child: Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final section in sections)
                  ActionChip(
                    label: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 230),
                      child: Text(section.heading, maxLines: 1, overflow: TextOverflow.ellipsis),
                    ),
                    onPressed: () => _scrollTo(section),
                    labelStyle: type(12.5, weight: 700, color: Night.muted),
                    backgroundColor: Night.mist,
                    side: BorderSide.none,
                    shape: const StadiumBorder(),
                    visualDensity: VisualDensity.compact,
                    materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                  ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),
        ReportBody(body: report.body, anchors: _sectionKeys),
        if (related.isNotEmpty) ...[
          const SizedBox(height: 26),
          Divider(height: 1, color: Night.line.withValues(alpha: 0.2)),
          const SizedBox(height: 16),
          Text('AUSSI SUR CE JOUEUR', style: type(11.5, weight: 800, color: Night.muted, spacing: 1.2)),
          const SizedBox(height: 10),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final r in related)
                ActionChip(
                  label: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 250),
                    child: Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                  ),
                  onPressed: () => context.push('/rapports/${r.id}'),
                  labelStyle: type(12.5, weight: 700, color: Night.fg.withValues(alpha: 0.9)),
                  backgroundColor: Night.mist,
                  side: BorderSide.none,
                  shape: const StadiumBorder(),
                  visualDensity: VisualDensity.compact,
                  materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                ),
            ],
          ),
        ],
        if (report.playerId != null) ...[
          const SizedBox(height: 22),
          OutlinedButton.icon(
            onPressed: _busy ? null : _pdf,
            icon: const Icon(Icons.picture_as_pdf_rounded),
            label: Text(_busy ? 'Compilation…' : 'Télécharger le rapport PDF'),
          ),
        ],
        if (_canEdit) ...[
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(child: OutlinedButton(onPressed: _edit, child: const Text('Modifier'))),
              const SizedBox(width: 10),
              Expanded(child: OutlinedButton(onPressed: _remove, child: const Text('Supprimer', style: TextStyle(color: Night.down)))),
            ],
          ),
          const SizedBox(height: 8),
          Text('Vous êtes l’auteur de ce rapport.', style: type(12.5, color: Night.muted)),
        ],
      ],
    );
  }
}

/// The player a report is about: photo, name, role, club; a tap opens his page.
class _PlayerCard extends StatelessWidget {
  const _PlayerCard({required this.id});

  final int id;

  @override
  Widget build(BuildContext context) => Loader<Player>(
    load: () async => Player.fromJson(await Services.of(context).api.kept<Json>('/players/$id')),
    builder: (context, p, _) => Padding(
      padding: const EdgeInsets.only(top: 14),
      child: Panel(
        padding: const EdgeInsets.fromLTRB(12, 10, 14, 10),
        onTap: () => context.push('/joueurs/$id'),
        child: Row(
          children: [
            Avatar(face: (id: p.id, name: p.name), size: 52),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(17, weight: 760)),
                  Text(
                    [f.role(p.role), ?p.club, ?p.league, if (p.age != null) '${p.age} ans'].whereType<String>().join(', '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: type(13, color: Night.muted),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, color: Night.muted),
          ],
        ),
      ),
    ),
  );
}

/// One titled part of a report, and the block it starts at.
class ReportSection {
  const ReportSection({required this.block, required this.heading});

  final int block;
  final String heading;
}

/// The labels the report builder writes; rendered as section headings when they stand alone.
const _sectionLabels = {
  'Contexte', 'Avec le ballon', 'Sans le ballon', 'Tactique', 'Mental & attitude', 'Physique',
  'Points forts', 'Limites & à revoir', 'Moments marquants', 'Verdict & suite', 'Notes libres', 'Captures',
};

final _imageLine = RegExp(r'^!\[[^\]]*\]\([^)]*\)\s*$');
final _imageAny = RegExp(r'!\[([^\]]*)\]\(([^)]*)\)');

/// A short line with no closing punctuation, followed by list items or quotes, is a heading.
bool _looksLikeHeading(String line, List<String> rest) {
  if (_sectionLabels.contains(line)) return true;
  if (line.length > 48 || RegExp(r'[.!?…:]$').hasMatch(line) || line.split(' ').length > 9) return false;
  return rest.isNotEmpty && rest.every((l) => l.startsWith('- ') || l.startsWith('«'));
}

class _Block {
  const _Block({this.heading, required this.lines});

  final String? heading;
  final List<String> lines;
}

/// Splits a report body into blocks, detecting the heading each block may start with.
List<_Block> _reportBlocks(String body) {
  final blocks = <_Block>[];
  for (final block in body.split(RegExp(r'\n{2,}'))) {
    final lines = block.split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
    if (lines.isEmpty) continue;
    final heading = _looksLikeHeading(lines.first, lines.sublist(1)) ? lines.first : null;
    blocks.add(_Block(heading: heading, lines: heading == null ? lines : lines.sublist(1)));
  }
  return blocks;
}

/// The headings of a report, in order, for the index shown above it.
List<ReportSection> reportSections(String body) => [
  for (final (i, block) in _reportBlocks(body).indexed)
    if (block.heading != null) ReportSection(block: i, heading: block.heading!),
];

/// Renders the report's structure: section headings, paragraphs, "- " runs as lists,
/// "« …" runs as quotes, and ![...](...) lines — including attached screenshots — as images.
class ReportBody extends StatelessWidget {
  const ReportBody({super.key, required this.body, this.anchors});

  final String body;

  /// Widget keys per block, so that the report index can scroll to its sections.
  final Map<int, GlobalKey>? anchors;

  @override
  Widget build(BuildContext context) {
    final blocks = _reportBlocks(body);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final (i, block) in blocks.indexed) ...[
          if (block.heading != null)
            Padding(
              key: anchors?[i],
              padding: EdgeInsets.only(top: i == 0 ? 0 : 18, bottom: 8),
              child: Row(
                children: [
                  Container(width: 4, height: 15, decoration: BoxDecoration(color: Night.accent, borderRadius: BorderRadius.circular(2))),
                  const SizedBox(width: 10),
                  Expanded(child: Text(block.heading!, style: type(12.5, weight: 800, color: Night.muted))),
                ],
              ),
            ),
          if (block.lines.isNotEmpty) _lines(context, block.lines),
        ],
      ],
    );
  }

  Widget _lines(BuildContext context, List<String> lines) {
    if (lines.every((l) => _imageLine.hasMatch(l))) {
      final images = [for (final l in lines) _reportImage(l)].whereType<Widget>().toList();
      if (images.isEmpty) return const SizedBox.shrink();
      return Wrap(spacing: 10, runSpacing: 10, children: images);
    }
    if (lines.every((l) => l.startsWith('- '))) {
      return Padding(
        padding: const EdgeInsets.only(left: 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final l in lines)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('•  ', style: type(16, weight: 800, color: Night.accent)),
                    Expanded(child: Text(l.substring(2), style: type(15.5, height: 1.55))),
                  ],
                ),
              ),
          ],
        ),
      );
    }
    if (lines.every((l) => l.startsWith('«'))) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          for (final l in lines)
            Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.fromLTRB(12, 6, 12, 6),
              decoration: BoxDecoration(border: Border(left: BorderSide(color: Night.accent.withValues(alpha: 0.5), width: 2))),
              child: Text(l, style: type(15, height: 1.55, color: Night.fg.withValues(alpha: 0.9))),
            ),
        ],
      );
    }
    return _inline(lines.join('\n'));
  }

  /// Text with embedded screenshots: ![alt](src) becomes an image inside the flow.
  Widget _inline(String text) {
    final spans = <InlineSpan>[];
    var at = 0;
    for (final m in _imageAny.allMatches(text)) {
      if (m.start > at) spans.add(TextSpan(text: text.substring(at, m.start)));
      final image = _reportImage(m.group(0)!);
      if (image != null) spans.add(WidgetSpan(alignment: PlaceholderAlignment.middle, child: Padding(padding: const EdgeInsets.symmetric(vertical: 6), child: image)));
      at = m.end;
    }
    if (at < text.length) spans.add(TextSpan(text: text.substring(at)));
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Text.rich(TextSpan(style: type(15.5, height: 1.7), children: spans)),
    );
  }

  /// A screenshot embedded in the report: data URLs decode locally, nothing else is fetched.
  Widget? _reportImage(String markdown) {
    final src = RegExp(r'\(([^)]*)\)').firstMatch(markdown)?.group(1) ?? '';
    final bytes = dataImageBytes(src);
    if (bytes == null) return null;
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: Image.memory(bytes, fit: BoxFit.cover, errorBuilder: (_, _, _) => const SizedBox.shrink()),
    );
  }
}
