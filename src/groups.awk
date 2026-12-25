# Partition the bundled EasyList domains. These are DNS name heuristics,
# not browser or application detection. Strict includes every entry.
{
	if ($0 ~ /track(ing|er|ers)|analytics|admeasure|adsafeprotected/) group = 3
	else if ($0 ~ /admob|mobads|mobilead|admobile|inappads|appads|adsdk|adserv[.]mobi|adtags[.]mobi|adcolony|mopub|tapjoy|vungle|inmobi|unityads|applovin|appnext|chartboost|adsmobi|mobiad|ads[.]samsung[.]com/) group = 2
	else if ($0 ~ /(^|[.-])(ads?|adserver|adservice|adserving|adnetwork|adtech|adform|adnxs|openx|pubmatic|rubiconproject|smartadserver|doubleclick|amazon-adsystem|googleads|googleadservices|bannerads|banners|popads|popunder|advertising|adclick|adroll|adverts|adtraffic|adexchange)([.-]|[0-9]|$)/) group = 1
	else if ($0 ~ /(^ad[sxvz]|advert|banner|popunder|adnetwork|adserver|adserv|adtech|adclick|admedia|admarket|adtraffic|ads[.]|adexchange|adzone|adpush|adsmart|adview|adspot|adstream|adnetwork)/) group = 1
	else group = 4
	if (substr(mask, group, 1) == "1") print
}
