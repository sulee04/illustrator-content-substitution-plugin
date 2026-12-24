/**
 * Adobe Illustrator ExtendScript (ES3) Host for Content Substitution Plugin.
 * Exposed on $.global.ContentSubHost.
 */
$.global.ContentSubHost = (function () {
  var PLACEHOLDER_RE = /^<\{([A-Za-z_$][A-Za-z0-9_$]*)\}>$/;

  // --- Minimal ES3 JSON serializer ---
  function escapeJsonString(str) {
    return String(str)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/\r/g, '\\r')
      .replace(/\n/g, '\\n')
      .replace(/\t/g, '\\t');
  }

  function toJson(val) {
    if (val === null || val === undefined) return 'null';
    var t = typeof val;
    if (t === 'number' || t === 'boolean') return String(val);
    if (t === 'string') return '"' + escapeJsonString(val) + '"';
    if (val instanceof Array) {
      var arrParts = [];
      for (var i = 0; i < val.length; i++) {
        arrParts.push(toJson(val[i]));
      }
      return '[' + arrParts.join(',') + ']';
    }
    var objParts = [];
    for (var k in val) {
      if (val.hasOwnProperty(k)) {
        objParts.push('"' + escapeJsonString(k) + '":' + toJson(val[k]));
      }
    }
    return '{' + objParts.join(',') + '}';
  }

  function parseJson(str) {
    return eval('(' + str + ')');
  }

  function arrayContains(arr, item) {
    for (var i = 0; i < arr.length; i++) {
      if (arr[i] === item) return true;
    }
    return false;
  }

  function extractPlaceholderId(name) {
    if (!name) return null;
    var m = PLACEHOLDER_RE.exec(String(name));
    return m ? m[1] : null;
  }

  // Illustrator bounds & artboardRect are [left, top, right, bottom] with top > bottom
  function rectsIntersect(a, b) {
    var aLeft = a[0], aTop = a[1], aRight = a[2], aBottom = a[3];
    var bLeft = b[0], bTop = b[1], bRight = b[2], bBottom = b[3];
    return !(aRight < bLeft || aLeft > bRight || aTop < bBottom || aBottom > bTop);
  }

  function isLayerEditable(layer) {
    var cur = layer;
    while (cur && cur.typename === 'Layer') {
      if (!cur.visible || cur.locked) return false;
      cur = cur.parent;
    }
    return true;
  }

  /**
   * Collects top-level pageItems across all editable layers whose bounds
   * intersect the given artboard rectangle.
   */
  function collectTemplateItems(doc, abRect) {
    var result = [];

    function scanLayer(layer) {
      if (!layer.visible || layer.locked) return;
      for (var i = 0; i < layer.pageItems.length; i++) {
        var item = layer.pageItems[i];
        if (item.locked || item.hidden) continue;
        try {
          if (rectsIntersect(item.geometricBounds, abRect)) {
            result.push(item);
          }
        } catch (e) {
          // Ignore items without valid bounds (e.g. empty guides)
        }
      }
      for (var j = 0; j < layer.layers.length; j++) {
        scanLayer(layer.layers[j]);
      }
    }

    for (var l = 0; l < doc.layers.length; l++) {
      scanLayer(doc.layers[l]);
    }
    return result;
  }

  /**
   * Recursively collects items matching `<{identifier}>` inside a root item
   * (supports nested GroupItems). Collected in a snapshot array before mutation.
   */
  function collectNamedTargets(rootItem, outTargets) {
    var id = extractPlaceholderId(rootItem.name);
    if (id) {
      outTargets.push({ id: id, item: rootItem });
      // If a GroupItem itself is named <{id}>, treat the whole group as the target
      return;
    }
    if (rootItem.typename === 'GroupItem') {
      for (var i = 0; i < rootItem.pageItems.length; i++) {
        collectNamedTargets(rootItem.pageItems[i], outTargets);
      }
    }
  }

  function getActiveDocumentInfo() {
    try {
      if (app.documents.length === 0) {
        return toJson({
          ok: false,
          detectedPlaceholders: [],
          error: 'No Illustrator document is currently open.',
        });
      }

      var doc = app.activeDocument;
      var abIndex = doc.artboards.getActiveArtboardIndex();
      var ab = doc.artboards[abIndex];
      var abRect = ab.artboardRect;

      var templateItems = collectTemplateItems(doc, abRect);
      var targets = [];
      for (var i = 0; i < templateItems.length; i++) {
        collectNamedTargets(templateItems[i], targets);
      }

      var uniqueIds = [];
      for (var j = 0; j < targets.length; j++) {
        if (!arrayContains(uniqueIds, targets[j].id)) {
          uniqueIds.push(targets[j].id);
        }
      }

      return toJson({
        ok: true,
        documentName: doc.name,
        activeArtboardName: ab.name,
        activeArtboardIndex: abIndex,
        detectedPlaceholders: uniqueIds,
      });
    } catch (err) {
      return toJson({
        ok: false,
        detectedPlaceholders: [],
        error: String(err),
      });
    }
  }

  function computeArtboardOrigin(index, baseRect, layout) {
    var left = baseRect[0];
    var top = baseRect[1];
    var right = baseRect[2];
    var bottom = baseRect[3];
    var abW = right - left;
    var abH = top - bottom;
    var gapX = Number(layout.spacingX) || 0;
    var gapY = Number(layout.spacingY) || 0;
    var count = Math.max(1, parseInt(layout.count, 10) || 1);
    var mode = layout.mode || 'grid-row';

    // Anchor start position: if keeping template, offset away so nothing overlaps it
    var startLeft = left;
    var startTop = top;
    if (layout.keepTemplate) {
      if (mode === 'single-row' || mode === 'grid-col') {
        startLeft = left + abW + gapX;
      } else {
        startTop = top - (abH + gapY);
      }
    }

    var col = 0;
    var row = 0;
    if (mode === 'single-row') {
      col = index;
      row = 0;
    } else if (mode === 'single-col') {
      col = 0;
      row = index;
    } else if (mode === 'grid-col') {
      row = index % count;
      col = Math.floor(index / count);
    } else {
      // grid-row (default)
      col = index % count;
      row = Math.floor(index / count);
    }

    var targetLeft = startLeft + col * (abW + gapX);
    var targetTop = startTop - row * (abH + gapY);
    return [targetLeft, targetTop, targetLeft + abW, targetTop - abH];
  }

  function replaceWithSvg(targetItem, svgFilePath, placeholderId, warnings, rowLabel) {
    var svgFile = new File(svgFilePath);
    if (!svgFile.exists) {
      warnings.push(rowLabel + ': SVG temp file not found for <{' + placeholderId + '}>.');
      return false;
    }

    var pBounds = targetItem.geometricBounds;
    var pLeft = pBounds[0], pTop = pBounds[1], pRight = pBounds[2], pBottom = pBounds[3];
    var pW = pRight - pLeft;
    var pH = pTop - pBottom;
    var pCx = (pLeft + pRight) / 2;
    var pCy = (pTop + pBottom) / 2;

    var container = targetItem.parent;
    var svgGroup = container.groupItems.createFromFile(svgFile);

    // Place at exact same z-order & container as placeholder
    svgGroup.move(targetItem, ElementPlacement.PLACEBEFORE);

    var gBounds = svgGroup.geometricBounds;
    var gW = gBounds[2] - gBounds[0];
    var gH = gBounds[1] - gBounds[3];

    if (gW > 0 && gH > 0 && pW > 0 && pH > 0) {
      var scale = Math.min(pW / gW, pH / gH);
      var pct = scale * 100;
      svgGroup.resize(
        pct,
        pct,
        true,  // changePositions
        true,  // changeFillPatterns
        true,  // changeFillGradients
        true,  // changeStrokePattern
        pct,   // changeLineWidths
        Transformation.CENTER
      );
    }

    // Center inside placeholder bounds
    var newBounds = svgGroup.geometricBounds;
    var newCx = (newBounds[0] + newBounds[2]) / 2;
    var newCy = (newBounds[1] + newBounds[3]) / 2;
    svgGroup.translate(pCx - newCx, pCy - newCy);

    svgGroup.name = placeholderId;
    targetItem.remove();
    return true;
  }

  function replaceWithText(targetItem, textValue, placeholderId, warnings, rowLabel) {
    if (targetItem.typename !== 'TextFrame') {
      warnings.push(
        rowLabel +
          ': <{' +
          placeholderId +
          '}> matched a ' +
          targetItem.typename +
          ' instead of TextFrame; skipped.'
      );
      return false;
    }

    // Illustrator TextFrame uses \r for paragraph breaks
    var normalized = String(textValue).replace(/\r\n/g, '\r').replace(/\n/g, '\r');
    targetItem.contents = normalized;
    return true;
  }

  function applySubstitutions(payloadJson) {
    try {
      if (app.documents.length === 0) {
        return toJson({
          ok: false,
          createdArtboards: 0,
          replacedCount: 0,
          warnings: [],
          error: 'No Illustrator document is currently open.',
        });
      }

      var payload = parseJson(payloadJson);
      var layout = payload.layout || {};
      var rows = payload.rows || [];

      if (rows.length === 0) {
        return toJson({
          ok: false,
          createdArtboards: 0,
          replacedCount: 0,
          warnings: [],
          error: 'No rows provided to generate.',
        });
      }

      var doc = app.activeDocument;
      var templateAbIndex = doc.artboards.getActiveArtboardIndex();
      var templateAb = doc.artboards[templateAbIndex];
      var templateRect = templateAb.artboardRect;
      var templateItems = collectTemplateItems(doc, templateRect);

      var warnings = [];
      if (templateItems.length === 0) {
        warnings.push('No unlocked/visible artwork was found on the active artboard.');
      }

      var createdArtboards = 0;
      var replacedCount = 0;

      for (var r = 0; r < rows.length; r++) {
        var rowSpec = rows[r];
        var rowLabel = 'Row ' + (r + 1);
        var targetRect = computeArtboardOrigin(r, templateRect, layout);
        var dx = targetRect[0] - templateRect[0];
        var dy = targetRect[1] - templateRect[1];

        var newAb = doc.artboards.add(targetRect);
        if (rowSpec.artboardName) {
          newAb.name = String(rowSpec.artboardName);
        }
        createdArtboards++;

        // Duplicate template items in reverse order so z-order is preserved
        var duplicatedItems = [];
        for (var i = templateItems.length - 1; i >= 0; i--) {
          var srcItem = templateItems[i];
          if (!isLayerEditable(srcItem.layer)) continue;
          var dup = srcItem.duplicate(srcItem.layer, ElementPlacement.PLACEATBEGINNING);
          if (dx !== 0 || dy !== 0) {
            dup.translate(dx, dy);
          }
          duplicatedItems.push(dup);
        }

        // Collect all <{identifier}> targets inside the duplicated artwork
        var targets = [];
        for (var d = 0; d < duplicatedItems.length; d++) {
          collectNamedTargets(duplicatedItems[d], targets);
        }

        var subs = rowSpec.substitutions || {};
        for (var t = 0; t < targets.length; t++) {
          var target = targets[t];
          if (!subs.hasOwnProperty(target.id)) continue;
          var sub = subs[target.id];
          if (!sub) continue;

          if (sub.type === 'svg') {
            if (replaceWithSvg(target.item, sub.filePath, target.id, warnings, rowLabel)) {
              replacedCount++;
            }
          } else if (sub.type === 'text') {
            if (replaceWithText(target.item, sub.value, target.id, warnings, rowLabel)) {
              replacedCount++;
            }
          }
        }
      }

      // Optionally remove the original template artboard & its artwork
      if (!layout.keepTemplate) {
        for (var k = 0; k < templateItems.length; k++) {
          try {
            templateItems[k].remove();
          } catch (e) {
            // Item may already be gone
          }
        }
        try {
          doc.artboards[templateAbIndex].remove();
        } catch (e2) {
          warnings.push('Could not remove original template artboard: ' + String(e2));
        }
      }

      app.redraw();

      return toJson({
        ok: true,
        createdArtboards: createdArtboards,
        replacedCount: replacedCount,
        warnings: warnings,
      });
    } catch (err) {
      return toJson({
        ok: false,
        createdArtboards: 0,
        replacedCount: 0,
        warnings: [],
        error: String(err),
      });
    }
  }

  return {
    getActiveDocumentInfo: getActiveDocumentInfo,
    applySubstitutions: applySubstitutions,
  };
})();
