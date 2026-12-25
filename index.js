/*!
 * parseurl
 * Copyright(c) 2014 Jonathan Ong
 * Copyright(c) 2014-2017 Douglas Christopher Wilson
 * MIT Licensed
 */

'use strict'

/**
 * Module dependencies.
 * @private
 */

var url = require('url')
var parse = url.parse // eslint-disable-line
var Url = url.Url

/**
 * Module exports.
 * @public
 */

module.exports = parseurl
module.exports.original = originalurl

/**
 * Parse the `req` url with memoization.
 *
 * @param {ServerRequest} req
 * @return {Object}
 * @public
 */

function parseurl (req) {
  var url = req.url

  if (url === undefined) {
    // URL is undefined
    return undefined
  }

  var parsed = req._parsedUrl

  if (fresh(url, parsed)) {
    // Return cached URL parse
    return parsed
  }

  // Parse the URL
  parsed = fastparse(url)
  parsed._raw = url

  return (req._parsedUrl = parsed)
};

/**
 * Parse the `req` original url with fallback and memoization.
 *
 * @param {ServerRequest} req
 * @return {Object}
 * @public
 */

function originalurl (req) {
  var url = req.originalUrl

  if (typeof url !== 'string') {
    // Fallback
    return parseurl(req)
  }

  var parsed = req._parsedOriginalUrl

  if (fresh(url, parsed)) {
    // Return cached URL parse
    return parsed
  }

  // Parse the URL
  parsed = fastparse(url)
  parsed._raw = url

  return (req._parsedOriginalUrl = parsed)
};

/**
 * Parse the `str` url with fast-path short-cut.
 *
 * @param {string} str
 * @return {Object}
 * @private
 */

function fastparse (str) {
  if (typeof str !== 'string' || str.charCodeAt(0) !== 0x2f /* / */) {
    return slowparse(str)
  }

  var pathname = str
  var query = null
  var search = null

  // This takes the regexp from https://github.com/joyent/node/pull/7878
  // Which is /^(\/[^?#\s]*)(\?[^#\s]*)?$/
  // And unrolls it into a for loop
  for (var i = 1; i < str.length; i++) {
    switch (str.charCodeAt(i)) {
      case 0x3f: /* ?  */
        if (search === null) {
          pathname = str.substring(0, i)
          query = str.substring(i + 1)
          search = str.substring(i)
        }
        break
      case 0x09: /* \t */
      case 0x0a: /* \n */
      case 0x0c: /* \f */
      case 0x0d: /* \r */
      case 0x20: /*    */
      case 0x23: /* #  */
      case 0xa0:
      case 0xfeff:
        return slowparse(str)
    }
  }

  var url = Url !== undefined
    ? new Url()
    : {}

  url.path = str
  url.href = str
  url.pathname = pathname

  if (search !== null) {
    url.query = query
    url.search = search
  }

  return url
}

/**
 * Parse the `str` url with the legacy parser, without throwing on
 * malformed absolute-form request targets (for example an invalid
 * port, which newer Node.js versions reject in `url.parse`).
 *
 * @param {string} str
 * @return {Object}
 * @private
 */

function slowparse (str) {
  if (typeof str !== 'string' || hasInvalidPort(str)) {
    return typeof str === 'string'
      ? fallbackparse(str)
      : parse(str)
  }

  try {
    return parse(str)
  } catch (err) {
    return fallbackparse(str)
  }
}

/**
 * Determine if `str` is an absolute URL with an invalid port.
 *
 * @param {string} str
 * @return {boolean}
 * @private
 */

function hasInvalidPort (str) {
  var match = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.exec(str)

  if (!match) {
    return false
  }

  var rest = str.substring(match[0].length)
  var end = rest.length
  var delimiters = ['/', '?', '#']

  for (var i = 0; i < delimiters.length; i++) {
    var index = rest.indexOf(delimiters[i])
    if (index !== -1 && index < end) {
      end = index
    }
  }

  var authority = rest.substring(0, end)
  var at = authority.lastIndexOf('@')
  var hostport = at === -1 ? authority : authority.substring(at + 1)
  var colon

  if (hostport.charCodeAt(0) === 0x5b /* [ */) {
    var close = hostport.indexOf(']')
    colon = close === -1 ? -1 : hostport.indexOf(':', close)
  } else {
    colon = hostport.lastIndexOf(':')
  }

  if (colon === -1) {
    return false
  }

  var port = hostport.substring(colon + 1)

  return port !== '' && (!/^\d+$/.test(port) || Number(port) > 65535)
}

/**
 * Build a safe parsed URL for a malformed `str`, keeping the raw
 * href and extracting the pathname, search and hash when present.
 * The authority is not trusted, so host fields are left empty.
 *
 * @param {string} str
 * @return {Object}
 * @private
 */

function fallbackparse (str) {
  var url = Url !== undefined
    ? new Url()
    : {}

  var rest = str
  var hashIndex = rest.indexOf('#')

  if (hashIndex !== -1) {
    url.hash = rest.substring(hashIndex)
    rest = rest.substring(0, hashIndex)
  }

  var searchIndex = rest.indexOf('?')

  if (searchIndex !== -1) {
    url.search = rest.substring(searchIndex)
    url.query = rest.substring(searchIndex + 1)
    rest = rest.substring(0, searchIndex)
  }

  var match = /^([a-zA-Z][a-zA-Z0-9+.-]*:)(\/\/)?/.exec(rest)
  var pathname = rest

  if (match) {
    url.protocol = match[1].toLowerCase()

    if (match[2]) {
      url.slashes = true
      var afterAuthority = rest.substring(match[0].length)
      var slashIndex = afterAuthority.indexOf('/')
      pathname = slashIndex === -1
        ? '/'
        : afterAuthority.substring(slashIndex)
    } else {
      pathname = rest.substring(match[0].length)
    }
  }

  url.href = str
  url.pathname = pathname
  url.path = pathname + (url.search || '')

  return url
}

/**
 * Determine if parsed is still fresh for url.
 *
 * @param {string} url
 * @param {object} parsedUrl
 * @return {boolean}
 * @private
 */

function fresh (url, parsedUrl) {
  return typeof parsedUrl === 'object' &&
    parsedUrl !== null &&
    (Url === undefined || parsedUrl instanceof Url) &&
    parsedUrl._raw === url
}
