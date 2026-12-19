import { useId } from 'react';
import './folio.css';

export function Engraving({ kind }: { kind: number }) {
    const id = useId().replace(/[^a-zA-Z0-9]/g, '');
    const foil = 'url(#f' + id + ')',
        edge = 'url(#e' + id + ')';
    return (
        <div className="engraving" aria-hidden="true">
            <svg
                width="100%"
                height="100%"
                viewBox="0 0 400 220"
                preserveAspectRatio="none"
            >
                {Array.from({ length: 42 }, (_, i) => (
                    <path
                        key={i}
                        d={`M-10 ${140 + i * 2.4} C150 ${270 + i * 3} 240 ${72 - i * 3} 420 ${-12 + i * 5}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth=".65"
                    />
                ))}
            </svg>
            <svg className="emblem" viewBox="0 0 160 160" fill="none">
                <defs>
                    <linearGradient id={'f' + id} x1="0" y1="0" x2="1" y2=".65">
                        {[
                            '#b88243',
                            '#ffedbc',
                            '#d59c54',
                            '#fff1c6',
                            '#c4904b',
                        ].map((c, i) => (
                            <stop key={i} offset={i / 4} stopColor={c} />
                        ))}
                    </linearGradient>
                    <linearGradient id={'e' + id} x1="0" y1="0" x2=".7" y2="1">
                        <stop stopColor="#fff0c1" />
                        <stop offset=".55" stopColor="#b8874f" />
                        <stop offset="1" stopColor="#694326" />
                    </linearGradient>
                </defs>
                <g strokeLinejoin="round" strokeLinecap="round">
                    {kind === 0 ? (
                        <g transform="rotate(-9 80 80)">
                            <path
                                d="M25 50 80 22 135 50 80 80Z"
                                fill={foil}
                                stroke="#ffedb9"
                            />
                            <path
                                d="M25 50 80 80V140L25 109Z"
                                fill={edge}
                                stroke="#ffe5ad"
                            />
                            <path
                                d="M80 80 135 50V109L80 140Z"
                                fill={foil}
                                stroke="#ffe5ad"
                            />
                            <path
                                d="M48 38 103 67V89L116 82V60L61 32Z"
                                fill="#6e4324"
                                opacity=".8"
                            />
                            <path
                                d="M64 102 Q43 84 42 98 Q41 107 58 114 M55 92 65 103 55 105"
                                stroke="#fff2cd"
                                strokeWidth="3.6"
                            />
                            {Array.from({ length: 10 }, (_, i) => (
                                <path
                                    key={i}
                                    d={`M${103 + i * 2.5} ${108 - i * 1.4}v8`}
                                    stroke="#513416"
                                    strokeWidth={i % 3 === 0 ? 2 : 1}
                                />
                            ))}
                        </g>
                    ) : kind === 2 ? (
                        <g transform="rotate(9 80 80)">
                            <path
                                d="M80 17Q100 34 134 37V74Q134 116 80 145Q26 116 26 74V37Q60 34 80 17Z"
                                fill={edge}
                                stroke="#fff0be"
                            />
                            <path
                                d="M80 24Q101 40 127 43V74Q127 110 80 137Q33 110 33 74V43Q60 40 80 24Z"
                                fill={foil}
                                stroke="#865a2b"
                            />
                            <path
                                d="M80 32Q101 47 120 49V75Q120 105 80 129Q40 105 40 75V49Q60 47 80 32Z"
                                stroke="#87551e"
                            />
                            <path
                                d="m58 78 16 16 30-35"
                                stroke="#614224"
                                strokeWidth="9"
                            />
                            <path
                                d="m58 76 16 16 30-35"
                                stroke="#fff4cc"
                                strokeWidth="5"
                            />
                        </g>
                    ) : kind === 3 ? (
                        <g transform="rotate(13 80 80)">
                            <rect
                                x="35"
                                y="21"
                                width="93"
                                height="121"
                                rx="10"
                                fill={edge}
                                stroke="#f9d68b"
                            />
                            <rect
                                x="35"
                                y="17"
                                width="93"
                                height="119"
                                rx="10"
                                fill="#ffebc7"
                            />
                            <path
                                d="M45 17H126V126H45Q35 126 35 136V27Q35 17 45 17"
                                fill={foil}
                                stroke="#ffe5af"
                            />
                            <path
                                d="M51 18V125M63 40H110M63 46H98"
                                stroke="#805227"
                                strokeWidth="2"
                            />
                            <path d="M96 126v22l8-6 8 6v-22" fill="#bc7043" />
                        </g>
                    ) : (
                        <g>
                            {[0, 1, 2].map((i) => (
                                <g
                                    key={i}
                                    transform={`translate(0 ${i * 18 - 18}) rotate(${i * 9 - 30} 80 80)`}
                                >
                                    <rect
                                        x="21"
                                        y="46"
                                        width="119"
                                        height="73"
                                        rx="11"
                                        fill={i === 2 ? foil : edge}
                                        stroke="#fff2c2"
                                    />
                                    <path
                                        d="M25 61H136"
                                        stroke="#613919"
                                        strokeWidth="7"
                                        opacity=".7"
                                    />
                                    <rect
                                        x="35"
                                        y="72"
                                        width="19"
                                        height="14"
                                        rx="3"
                                        fill={edge}
                                        stroke="#fff3ca"
                                    />
                                    <path
                                        d="M35 104H72"
                                        stroke="#72431d"
                                        strokeWidth="3"
                                    />
                                    <circle
                                        cx="111"
                                        cy="97"
                                        r="10"
                                        fill="#fff2c1"
                                    />
                                    <circle
                                        cx="122"
                                        cy="97"
                                        r="10"
                                        fill="#875129"
                                        opacity=".7"
                                    />
                                </g>
                            ))}
                        </g>
                    )}
                </g>
            </svg>
        </div>
    );
}
