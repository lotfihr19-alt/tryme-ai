<?php
/**
 * Plugin Name:       TRYON AI Virtual Try-On
 * Plugin URI:        https://tryonai.com
 * Description:       Adds an AI "Try it on" button to your existing WooCommerce product pages. Your products, cart, orders and checkout stay in WooCommerce.
 * Version:           1.0.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * WC requires at least: 7.0
 * Author:            TRYON AI
 * License:           GPL-2.0-or-later
 * Text Domain:       tryon-ai
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'TRYON_AI_VERSION', '1.0.0' );
define( 'TRYON_AI_DEFAULT_WIDGET_URL', 'https://cdn.tryonai.com/widget.js' );

// HPOS / custom order tables: the plugin never touches orders, declare compatibility.
add_action( 'before_woocommerce_init', function () {
	if ( class_exists( \Automattic\WooCommerce\Utilities\FeaturesUtil::class ) ) {
		\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility( 'custom_order_tables', __FILE__, true );
	}
} );

final class TryOn_AI_Plugin {
	const OPTION = 'tryon_ai_settings';

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'admin_menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
		add_action( 'wp_head', array( __CLASS__, 'print_head' ), 1 );
		add_filter( 'plugin_action_links_' . plugin_basename( __FILE__ ), array( __CLASS__, 'action_links' ) );
	}

	public static function settings() {
		$defaults = array( 'site_key' => '', 'verification_token' => '', 'widget_url' => TRYON_AI_DEFAULT_WIDGET_URL, 'all_pages' => '0' );
		return wp_parse_args( (array) get_option( self::OPTION, array() ), $defaults );
	}

	public static function sanitize( $input ) {
		$out = array();
		$key = isset( $input['site_key'] ) ? trim( (string) $input['site_key'] ) : '';
		$out['site_key'] = preg_match( '/^pk_(live|test)_[A-Za-z0-9]{24}$/', $key ) ? $key : '';
		if ( '' !== $key && '' === $out['site_key'] ) {
			add_settings_error( self::OPTION, 'bad_key', __( 'That site key does not look right. Copy it from TRYON AI > Installation.', 'tryon-ai' ) );
		}
		$token = isset( $input['verification_token'] ) ? trim( (string) $input['verification_token'] ) : '';
		$out['verification_token'] = preg_match( '/^[a-f0-9]{32}$/', $token ) ? $token : '';
		$url = isset( $input['widget_url'] ) ? esc_url_raw( trim( (string) $input['widget_url'] ), array( 'https' ) ) : '';
		$out['widget_url'] = $url ? $url : TRYON_AI_DEFAULT_WIDGET_URL;
		$out['all_pages'] = ! empty( $input['all_pages'] ) ? '1' : '0';
		return $out;
	}

	public static function admin_menu() {
		$parent = class_exists( 'WooCommerce' ) ? 'woocommerce' : 'options-general.php';
		add_submenu_page( $parent, 'TRYON AI', 'TRYON AI', 'manage_options', 'tryon-ai', array( __CLASS__, 'render_page' ) );
	}

	public static function action_links( $links ) {
		$url = admin_url( class_exists( 'WooCommerce' ) ? 'admin.php?page=tryon-ai' : 'options-general.php?page=tryon-ai' );
		array_unshift( $links, '<a href="' . esc_url( $url ) . '">' . esc_html__( 'Settings', 'tryon-ai' ) . '</a>' );
		return $links;
	}

	public static function register_settings() {
		register_setting( 'tryon_ai', self::OPTION, array( 'sanitize_callback' => array( __CLASS__, 'sanitize' ) ) );
	}

	public static function render_page() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$s = self::settings();
		?>
		<div class="wrap">
			<h1>TRYON AI Virtual Try-On</h1>
			<p><?php esc_html_e( 'Adds a "Try it on" button to your product pages. Your products, cart, orders and checkout stay in WooCommerce.', 'tryon-ai' ); ?></p>
			<?php settings_errors( self::OPTION ); ?>
			<form method="post" action="options.php">
				<?php settings_fields( 'tryon_ai' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="tryon_site_key"><?php esc_html_e( 'Site key', 'tryon-ai' ); ?></label></th>
						<td><input name="<?php echo esc_attr( self::OPTION ); ?>[site_key]" id="tryon_site_key" type="text" class="regular-text code" value="<?php echo esc_attr( $s['site_key'] ); ?>" placeholder="pk_live_..." />
						<p class="description"><?php esc_html_e( 'From your TRYON AI dashboard, page Installation.', 'tryon-ai' ); ?></p></td>
					</tr>
					<tr>
						<th scope="row"><label for="tryon_token"><?php esc_html_e( 'Verification token (optional)', 'tryon-ai' ); ?></label></th>
						<td><input name="<?php echo esc_attr( self::OPTION ); ?>[verification_token]" id="tryon_token" type="text" class="regular-text code" value="<?php echo esc_attr( $s['verification_token'] ); ?>" />
						<p class="description"><?php esc_html_e( 'Only if automatic domain verification fails. Printed as a meta tag on your homepage.', 'tryon-ai' ); ?></p></td>
					</tr>
					<tr>
						<th scope="row"><?php esc_html_e( 'Load on', 'tryon-ai' ); ?></th>
						<td><label><input name="<?php echo esc_attr( self::OPTION ); ?>[all_pages]" type="checkbox" value="1" <?php checked( '1', $s['all_pages'] ); ?> /> <?php esc_html_e( 'Every page (for themes with quick-view popups). By default only product pages and the homepage.', 'tryon-ai' ); ?></label></td>
					</tr>
					<tr>
						<th scope="row"><label for="tryon_widget_url"><?php esc_html_e( 'Widget URL', 'tryon-ai' ); ?></label></th>
						<td><input name="<?php echo esc_attr( self::OPTION ); ?>[widget_url]" id="tryon_widget_url" type="url" class="regular-text code" value="<?php echo esc_attr( $s['widget_url'] ); ?>" /></td>
					</tr>
				</table>
				<?php submit_button(); ?>
			</form>
		</div>
		<?php
	}

	/** Product data for the widget, straight from WooCommerce (no copy is stored by TRYON AI). */
	private static function product_payload( $product ) {
		$image_id = $product->get_image_id();
		$image    = $image_id ? wp_get_attachment_image_url( $image_id, 'full' ) : '';
		$terms    = get_the_terms( $product->get_id(), 'product_cat' );
		$category = ( $terms && ! is_wp_error( $terms ) ) ? implode( ' > ', wp_list_pluck( $terms, 'name' ) ) : '';
		$variants = array();
		if ( $product->is_type( 'variable' ) ) {
			foreach ( array_slice( $product->get_available_variations(), 0, 100 ) as $v ) {
				$color = '';
				$size  = '';
				foreach ( (array) $v['attributes'] as $attr => $value ) {
					$name = strtolower( preg_replace( '/^attribute_(pa_)?/', '', $attr ) );
					if ( preg_match( '/^(colou?r|couleur|farbe|colore)$/', $name ) ) {
						$color = $value;
					} elseif ( preg_match( '/^(size|taille|taglia|talla)$/', $name ) ) {
						$size = $value;
					}
				}
				$variants[] = array(
					'id'        => (string) $v['variation_id'],
					'color'     => $color ? $color : null,
					'size'      => $size ? $size : null,
					'price'     => isset( $v['display_price'] ) ? (float) $v['display_price'] : null,
					'available' => ! empty( $v['is_in_stock'] ),
					'imageUrl'  => ! empty( $v['image']['full_src'] ) ? $v['image']['full_src'] : null,
				);
			}
		}
		return array_filter( array(
			'id'       => (string) $product->get_id(),
			'name'     => wp_strip_all_tags( $product->get_name() ),
			'image'    => $image,
			'url'      => get_permalink( $product->get_id() ),
			'price'    => (float) wc_get_price_to_display( $product ),
			'currency' => get_woocommerce_currency(),
			'category' => $category,
			'variants' => $variants,
		), function ( $x ) { return null !== $x && '' !== $x && array() !== $x; } );
	}

	public static function print_head() {
		$s = self::settings();
		if ( '' === $s['site_key'] ) {
			return;
		}
		if ( $s['verification_token'] && ( is_front_page() || is_home() ) ) {
			echo '<meta name="tryon-site-verification" content="' . esc_attr( $s['verification_token'] ) . '">' . "\n";
		}
		$on_product = function_exists( 'is_product' ) && is_product();
		if ( ! $on_product && ! is_front_page() && '1' !== $s['all_pages'] ) {
			return;
		}
		if ( $on_product ) {
			$product = wc_get_product( get_queried_object_id() );
			if ( $product ) {
				// The widget still reads the live colour/size selects, so variation changes are picked up.
				echo "<script>window.TryOnAI=window.TryOnAI||[];if(Array.isArray(window.TryOnAI))window.TryOnAI.push(['setProductDefaults'," . wp_json_encode( self::product_payload( $product ) ) . "]);</script>\n";
			}
		}
		printf(
			'<script src="%s" data-site-key="%s" data-platform="woocommerce" async></script>' . "\n",
			esc_url( $s['widget_url'] ),
			esc_attr( $s['site_key'] )
		);
	}
}

TryOn_AI_Plugin::init();
